import type { Task, TaskAttachment, TaskComment, User } from '../types';

export const MAX_COMMENT_ATTACHMENT_SIZE = 50 * 1024 * 1024; // 50 МБ
export const MAX_COMMENT_INLINE_DATAURL_SIZE = 2 * 1024 * 1024; // 2 МБ
export const ALLOWED_COMMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg'];

export function canModifyTaskComment(
  comment: Pick<TaskComment, 'authorId'> | null | undefined,
  user: Pick<User, 'id' | 'role'> | null | undefined
): boolean {
  if (!comment || !user) return false;
  if (user.role === 'viewer') return false;
  return user.role === 'admin' || comment.authorId === user.id;
}

export function canEditTaskComment(
  comment: Pick<TaskComment, 'authorId'> | null | undefined,
  user: Pick<User, 'id' | 'role'> | null | undefined
): boolean {
  return canModifyTaskComment(comment, user);
}

export function canDeleteTaskComment(
  comment: Pick<TaskComment, 'authorId'> | null | undefined,
  user: Pick<User, 'id' | 'role'> | null | undefined
): boolean {
  return canModifyTaskComment(comment, user);
}

export function getTaskCommentPermissions(
  comment: Pick<TaskComment, 'authorId'> | null | undefined,
  user: Pick<User, 'id' | 'role'> | null | undefined
): { canEdit: boolean; canDelete: boolean } {
  return {
    canEdit: canEditTaskComment(comment, user),
    canDelete: canDeleteTaskComment(comment, user),
  };
}

export function insertReplyMention(currentText: string, authorName: string): string {
  const cleanName = authorName.trim();
  if (!cleanName) return currentText;
  const token = `@${cleanName}`;
  if (currentText.includes(token)) {
    return !currentText || currentText.endsWith(' ') || currentText.endsWith('\n')
      ? currentText
      : `${currentText} `;
  }
  const suffix = `${token} `;
  if (!currentText || currentText.endsWith(' ') || currentText.endsWith('\n')) {
    return `${currentText}${suffix}`;
  }
  return `${currentText} ${suffix}`;
}

export function extractCommentMentionIds(text: string, users: User[]): string[] {
  const ids = new Set<string>();
  for (const user of users) {
    if (user.fullName && text.includes(`@${user.fullName}`)) {
      ids.add(user.id);
    }
  }
  return Array.from(ids);
}

export function getTaskNotificationRecipients(
  task: Pick<Task, 'authorId' | 'assigneeId' | 'headExecutorId' | 'assigneeIds'> | undefined,
  senderId: string,
  mentionedIds: string[],
  notifyParticipants: boolean
): { mentionIds: string[]; participantIds: string[] } {
  const mentionSet = new Set(
    mentionedIds.filter((id) => Boolean(id) && id !== senderId)
  );
  const participantSet = new Set<string>();

  if (notifyParticipants && task) {
    const candidates = [
      task.authorId,
      task.assigneeId,
      task.headExecutorId,
      ...(task.assigneeIds || []),
    ];
    for (const id of candidates) {
      if (id && id !== senderId && !mentionSet.has(id)) {
        participantSet.add(id);
      }
    }
  }

  return {
    mentionIds: Array.from(mentionSet),
    participantIds: Array.from(participantSet),
  };
}

export function formatCommentTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCommentFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function getUserInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

export async function readCommentFiles(
  fileList: FileList | File[],
  uploadedBy?: string
): Promise<{ attachments: TaskAttachment[]; errors: string[] }> {
  const files = Array.from(fileList);
  const attachments: TaskAttachment[] = [];
  const errors: string[] = [];

  for (const file of files) {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_COMMENT_EXTENSIONS.includes(ext)) {
      errors.push(`Файл «${file.name}»: неподдерживаемый формат`);
      continue;
    }
    if (file.size > MAX_COMMENT_ATTACHMENT_SIZE) {
      errors.push(`Файл «${file.name}» превышает 50 МБ`);
      continue;
    }

    let dataUrl: string | undefined;
    if (file.size <= MAX_COMMENT_INLINE_DATAURL_SIZE) {
      try {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Ошибка чтения файла'));
          reader.readAsDataURL(file);
        });
      } catch {
        dataUrl = undefined;
      }
    }

    attachments.push({
      id: `catt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      type: file.type || ext,
      dataUrl,
      uploadedAt: new Date().toISOString(),
      uploadedBy,
    });
  }

  return { attachments, errors };
}
