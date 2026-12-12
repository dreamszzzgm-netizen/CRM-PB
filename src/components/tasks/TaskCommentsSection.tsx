import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bell,
  Check,
  Download,
  FileText,
  MessageSquare,
  Paperclip,
  Pencil,
  Reply,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { Task, TaskAttachment, TaskComment, User } from '../../types';
import {
  extractCommentMentionIds,
  formatCommentFileSize,
  formatCommentTimestamp,
  getTaskCommentPermissions,
  getTaskNotificationRecipients,
  getUserInitials,
  insertReplyMention,
  readCommentFiles,
} from '../../lib/task-comments';
import { PearlButton } from '../ui/pearl-button';

interface TaskCommentsSectionProps {
  task: Pick<Task, 'id' | 'authorId' | 'assigneeId' | 'headExecutorId' | 'assigneeIds'>;
  comments: TaskComment[];
  users: User[];
  currentUser: User;
  isReadOnly: boolean;
  onAdd: (
    text: string,
    mentionIds: string[],
    options: { attachments: TaskAttachment[]; notifyUsers: boolean }
  ) => void;
  onEdit: (
    commentId: string,
    text: string,
    mentionIds: string[],
    attachments: TaskAttachment[]
  ) => void;
  onDelete: (commentId: string) => void;
  maxHeightClass?: string;
  autoFocusInput?: boolean;
}

const ACCEPTED_FILE_EXTENSIONS = '.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg';

export const TaskCommentsSection: React.FC<TaskCommentsSectionProps> = ({
  task,
  comments,
  users,
  currentUser,
  isReadOnly,
  onAdd,
  onEdit,
  onDelete,
  maxHeightClass = 'max-h-[420px]',
  autoFocusInput = false,
}) => {
  const [draft, setDraft] = useState('');
  const [stagedAttachments, setStagedAttachments] = useState<TaskAttachment[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [notifyUsers, setNotifyUsers] = useState(false);
  const [showMentionPicker, setShowMentionPicker] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editAttachments, setEditAttachments] = useState<TaskAttachment[]>([]);
  const [editFileErrors, setEditFileErrors] = useState<string[]>([]);
  const [showEditMentionPicker, setShowEditMentionPicker] = useState(false);

  const feedRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const prevCountRef = useRef(comments.length);

  // Reset composer/edit state when switching tasks
  useEffect(() => {
    setDraft('');
    setStagedAttachments([]);
    setFileErrors([]);
    setNotifyUsers(false);
    setShowMentionPicker(false);
    setEditingId(null);
    setEditText('');
    setEditAttachments([]);
    setEditFileErrors([]);
    setShowEditMentionPicker(false);
    prevCountRef.current = comments.length;
  }, [task.id]);

  // Keep feed scrolled to bottom when new comments are added
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    if (comments.length > prevCountRef.current) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: 'smooth',
      });
    }
    prevCountRef.current = comments.length;
  }, [comments.length]);

  useEffect(() => {
    if (autoFocusInput && !isReadOnly) {
      composerRef.current?.focus();
    }
  }, [autoFocusInput, isReadOnly]);

  useEffect(() => {
    if (editingId) {
      editInputRef.current?.focus();
      const len = editInputRef.current?.value.length ?? 0;
      editInputRef.current?.setSelectionRange(len, len);
    }
  }, [editingId]);

  const sortedComments = useMemo(
    () =>
      [...comments].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [comments]
  );

  const mentionCandidates = useMemo(() => {
    const others = users.filter((u) => u.id !== currentUser.id);
    return others.length > 0 ? others : users;
  }, [users, currentUser.id]);

  const draftMentionIds = useMemo(
    () => extractCommentMentionIds(draft, users),
    [draft, users]
  );

  const recipientPreview = useMemo(() => {
    const { mentionIds, participantIds } = getTaskNotificationRecipients(
      task,
      currentUser.id,
      draftMentionIds,
      notifyUsers
    );
    const allIds = [...mentionIds, ...participantIds];
    return allIds
      .map((id) => users.find((u) => u.id === id)?.fullName)
      .filter((name): name is string => Boolean(name));
  }, [task, currentUser.id, draftMentionIds, notifyUsers, users]);

  const handleFilesSelected = async (
    files: FileList | null,
    target: 'composer' | 'edit'
  ) => {
    if (!files || files.length === 0 || isReadOnly) return;
    const { attachments, errors } = await readCommentFiles(files, currentUser.fullName);
    if (target === 'composer') {
      if (attachments.length > 0) {
        setStagedAttachments((prev) => [...prev, ...attachments]);
      }
      setFileErrors(errors);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } else {
      if (attachments.length > 0) {
        setEditAttachments((prev) => [...prev, ...attachments]);
      }
      setEditFileErrors(errors);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
    }
  };

  const handleInsertMention = (fullName: string, target: 'composer' | 'edit') => {
    const token = `@${fullName} `;
    if (target === 'edit') {
      setEditText((prev) =>
        !prev || prev.endsWith(' ') || prev.endsWith('\n') ? `${prev}${token}` : `${prev} ${token}`
      );
      setShowEditMentionPicker(false);
      setTimeout(() => editInputRef.current?.focus(), 0);
    } else {
      setDraft((prev) =>
        !prev || prev.endsWith(' ') || prev.endsWith('\n') ? `${prev}${token}` : `${prev} ${token}`
      );
      setShowMentionPicker(false);
      setTimeout(() => composerRef.current?.focus(), 0);
    }
  };

  const handleReplyToComment = (authorName: string) => {
    if (isReadOnly) return;
    setDraft((prev) => insertReplyMention(prev, authorName));
    setShowMentionPicker(false);
    setTimeout(() => {
      const input = composerRef.current;
      if (!input) return;
      input.focus();
      const len = input.value.length;
      input.setSelectionRange(len, len);
      input.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 0);
  };

  const handleSubmitDraft = () => {
    const trimmed = draft.trim();
    if ((!trimmed && stagedAttachments.length === 0) || isReadOnly) return;
    const mentionIds = extractCommentMentionIds(trimmed, users);
    onAdd(trimmed, mentionIds, {
      attachments: stagedAttachments,
      notifyUsers,
    });
    setDraft('');
    setStagedAttachments([]);
    setFileErrors([]);
    setNotifyUsers(false);
    setShowMentionPicker(false);
  };

  const startEdit = (comment: TaskComment) => {
    if (isReadOnly || !getTaskCommentPermissions(comment, currentUser).canEdit) return;
    setEditingId(comment.id);
    setEditText(comment.text);
    setEditAttachments(comment.attachments ? [...comment.attachments] : []);
    setEditFileErrors([]);
    setShowEditMentionPicker(false);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
    setEditAttachments([]);
    setEditFileErrors([]);
    setShowEditMentionPicker(false);
  };

  const saveEdit = (commentId: string) => {
    const target = comments.find((c) => c.id === commentId);
    if (isReadOnly || !target || !getTaskCommentPermissions(target, currentUser).canEdit) return;
    const trimmed = editText.trim();
    if (!trimmed && editAttachments.length === 0) return;
    const mentionIds = extractCommentMentionIds(trimmed, users);
    onEdit(commentId, trimmed, mentionIds, editAttachments);
    cancelEdit();
  };

  const renderCommentText = (text: string) => {
    const sortedNames = [...users]
      .filter((u) => u.fullName)
      .map((u) => `@${u.fullName}`)
      .sort((a, b) => b.length - a.length);

    if (sortedNames.length === 0) return text;
    const escaped = sortedNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'g');

    return text.split(regex).map((part, idx) =>
      sortedNames.includes(part) ? (
        <span
          key={idx}
          className="rounded bg-[#E8EFF3] px-1 py-0.5 font-medium text-[#0358A1] dark:bg-sky-950/60 dark:text-sky-300"
        >
          {part}
        </span>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  return (
    <div className="space-y-3">
      {/* Chronological comments list */}
      <div
        ref={feedRef}
        aria-label="Список комментариев к задаче"
        className={`overflow-y-auto rounded-xl border border-[#DFE6ED] bg-white dark:border-slate-800 dark:bg-slate-900 ${maxHeightClass}`}
      >
        {sortedComments.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-7 text-center">
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFE6ED] bg-[#F5F7FA] text-[#345064]/75 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
              <MessageSquare className="h-4 w-4" />
            </div>
            <p className="text-xs font-semibold text-[#15324B] dark:text-slate-200">
              Комментариев пока нет
            </p>
            <p className="mt-0.5 text-[11px] text-[#345064]/80 dark:text-slate-400">
              {isReadOnly
                ? 'Обсуждение по данной задаче пока отсутствует.'
                : 'Оставьте комментарий, прикрепите файл или упомяните коллегу через @.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#DFE6ED]/75 dark:divide-slate-800">
            {sortedComments.map((comment) => {
              const authorUser = users.find((u) => u.id === comment.authorId);
              const isMine = comment.authorId === currentUser.id;
              const permissions = getTaskCommentPermissions(comment, currentUser);
              const canEdit = !isReadOnly && permissions.canEdit;
              const canDelete = !isReadOnly && permissions.canDelete;
              const isEditing = editingId === comment.id;

              if (isEditing) {
                return (
                  <div
                    key={comment.id}
                    className="bg-[#F5F7FA]/80 p-3.5 dark:bg-slate-800/40"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#15324B] dark:text-slate-100">
                        Редактирование комментария
                      </span>
                      <span className="text-[11px] tabular-nums text-[#345064]/75 dark:text-slate-400">
                        {formatCommentTimestamp(comment.createdAt)}
                      </span>
                    </div>

                    {showEditMentionPicker && (
                      <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#DFE6ED] bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                        <span className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                          Упомянуть:
                        </span>
                        {mentionCandidates.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => handleInsertMention(u.fullName, 'edit')}
                            className="cursor-pointer rounded-md border border-[#DFE6ED] bg-[#F5F7FA] px-2 py-0.5 text-[11px] font-medium text-[#15324B] transition-colors hover:border-[#0358A1] hover:text-[#0358A1] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                          >
                            @{u.fullName}
                          </button>
                        ))}
                      </div>
                    )}

                    <textarea
                      ref={editInputRef}
                      rows={3}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault();
                          saveEdit(comment.id);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          e.nativeEvent.stopPropagation();
                          if (showEditMentionPicker) {
                            setShowEditMentionPicker(false);
                          } else {
                            cancelEdit();
                          }
                        }
                      }}
                      aria-label="Редактировать комментарий"
                      className="w-full resize-y rounded-lg border border-[#0358A1] bg-white px-3 py-2 text-xs leading-relaxed text-[#15324B] focus:outline-none dark:border-sky-500 dark:bg-slate-900 dark:text-slate-100"
                    />

                    <input
                      ref={editFileInputRef}
                      type="file"
                      multiple
                      accept={ACCEPTED_FILE_EXTENSIONS}
                      className="hidden"
                      onChange={(e) => handleFilesSelected(e.target.files, 'edit')}
                    />

                    {editFileErrors.length > 0 && (
                      <div className="mt-1.5 space-y-0.5 text-[11px] text-[#BA2138] dark:text-rose-400">
                        {editFileErrors.map((err, i) => (
                          <p key={i}>{err}</p>
                        ))}
                      </div>
                    )}

                    {editAttachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {editAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFE6ED] bg-white px-2 py-1 text-[11px] text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <FileText className="h-3 w-3 shrink-0 text-[#0358A1] dark:text-sky-400" />
                            <span className="max-w-[180px] truncate font-medium">{att.name}</span>
                            <span className="tabular-nums text-[#345064]/75 dark:text-slate-400">
                              {formatCommentFileSize(att.size)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditAttachments((prev) => prev.filter((a) => a.id !== att.id))
                              }
                              aria-label={`Удалить вложение ${att.name}`}
                              className="cursor-pointer rounded p-0.5 text-[#345064]/75 hover:bg-rose-50 hover:text-[#BA2138] dark:text-slate-400 dark:hover:bg-rose-950/40"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowEditMentionPicker((prev) => !prev)}
                          aria-pressed={showEditMentionPicker}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DFE6ED] bg-white px-2 py-1 text-[11px] font-medium text-[#345064] hover:border-[#0358A1] hover:text-[#0358A1] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300"
                        >
                          <AtSign className="h-3 w-3" />
                          <span>Упомянуть</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => editFileInputRef.current?.click()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DFE6ED] bg-white px-2 py-1 text-[11px] font-medium text-[#345064] hover:border-[#0358A1] hover:text-[#0358A1] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300"
                        >
                          <Paperclip className="h-3 w-3" />
                          <span>Файл</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <PearlButton
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={cancelEdit}
                          icon={<X className="h-3 w-3" />}
                        >
                          Отмена
                        </PearlButton>
                        <PearlButton
                          type="button"
                          variant="primary"
                          size="xs"
                          disabled={!editText.trim() && editAttachments.length === 0}
                          onClick={() => saveEdit(comment.id)}
                          icon={<Check className="h-3 w-3" />}
                        >
                          Сохранить
                        </PearlButton>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <article
                  key={comment.id}
                  className="group px-3.5 py-3 transition-colors hover:bg-[#F5F7FA]/55 dark:hover:bg-slate-800/30"
                >
                  <div className="flex items-start gap-2.5">
                    {authorUser?.avatar ? (
                      <img
                        src={authorUser.avatar}
                        alt={comment.authorName}
                        className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#DFE6ED] bg-[#E8EFF3] text-[11px] font-semibold text-[#0358A1] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
                      >
                        {getUserInitials(comment.authorName)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-semibold text-[#15324B] dark:text-slate-100">
                            {comment.authorName}
                          </span>
                          {isMine && (
                            <span className="text-[11px] text-[#345064]/75 dark:text-slate-400">
                              (Вы)
                            </span>
                          )}
                          <span aria-hidden="true" className="text-[#DFE6ED] dark:text-slate-700">
                            ·
                          </span>
                          <time
                            dateTime={comment.createdAt}
                            className="text-[11px] tabular-nums text-[#345064]/80 dark:text-slate-400"
                          >
                            {formatCommentTimestamp(comment.createdAt)}
                          </time>
                          {comment.updatedAt && (
                            <span
                              title={`Изменён ${formatCommentTimestamp(comment.updatedAt)}`}
                              className="text-[11px] text-[#345064]/70 dark:text-slate-400"
                            >
                              (изменён)
                            </span>
                          )}
                          {comment.notifyUsers && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#0358A1] dark:text-sky-400">
                              <Bell className="h-3 w-3" />
                              <span>С уведомлением</span>
                            </span>
                          )}
                        </div>

                        {(!isReadOnly || canEdit || canDelete) && (
                          <div className="flex shrink-0 items-center gap-1">
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleReplyToComment(authorUser?.fullName || comment.authorName)
                                }
                                title={`Ответить ${comment.authorName}`}
                                aria-label={`Ответить ${comment.authorName}`}
                                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#345064] transition-colors hover:bg-[#E8EFF3] hover:text-[#0358A1] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-300"
                              >
                                <Reply className="h-3 w-3" />
                                <span>Ответить</span>
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => startEdit(comment)}
                                title="Редактировать комментарий"
                                aria-label="Редактировать комментарий"
                                className="cursor-pointer rounded p-1 text-[#345064] opacity-75 transition-opacity hover:bg-[#E8EFF3] hover:text-[#0358A1] group-hover:opacity-100 group-focus-within:opacity-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-300"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onDelete(comment.id)}
                                title="Удалить комментарий"
                                aria-label="Удалить комментарий"
                                className="cursor-pointer rounded p-1 text-[#345064] opacity-75 transition-opacity hover:bg-rose-50 hover:text-[#BA2138] group-hover:opacity-100 group-focus-within:opacity-100 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {comment.text && (
                        <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#15324B] dark:text-slate-200">
                          {renderCommentText(comment.text)}
                        </p>
                      )}

                      {comment.attachments && comment.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {comment.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFE6ED] bg-[#F5F7FA] px-2.5 py-1 text-xs text-[#15324B] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[#0358A1] dark:text-sky-400" />
                              <span className="max-w-[200px] truncate font-medium">
                                {att.name}
                              </span>
                              <span className="text-[11px] tabular-nums text-[#345064]/80 dark:text-slate-400">
                                {formatCommentFileSize(att.size)}
                              </span>
                              {att.dataUrl ? (
                                <a
                                  href={att.dataUrl}
                                  download={att.name}
                                  title={`Скачать ${att.name}`}
                                  aria-label={`Скачать ${att.name}`}
                                  className="rounded p-0.5 text-[#0358A1] hover:bg-white dark:text-sky-400 dark:hover:bg-slate-700"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              ) : (
                                <span
                                  title="Файл превышает 2 МБ — сохранены метаданные без локальной копии"
                                  className="text-[10.5px] text-[#345064]/70 dark:text-slate-400"
                                >
                                  (мета)
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Composer */}
      {!isReadOnly && (
        <div className="rounded-xl border border-[#DFE6ED] bg-[#F5F7FA]/65 p-3 dark:border-slate-800 dark:bg-slate-950/40">
          {showMentionPicker && (
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#DFE6ED] bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
              <span className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Упомянуть сотрудника:
              </span>
              {mentionCandidates.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleInsertMention(u.fullName, 'composer')}
                  className="cursor-pointer rounded-md border border-[#DFE6ED] bg-[#F5F7FA] px-2 py-0.5 text-[11px] font-medium text-[#15324B] transition-colors hover:border-[#0358A1] hover:text-[#0358A1] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                >
                  @{u.fullName}
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={composerRef}
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSubmitDraft();
              } else if (e.key === 'Escape' && showMentionPicker) {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                setShowMentionPicker(false);
              }
            }}
            placeholder="Добавить комментарий... Используйте @ для упоминания (Ctrl+Enter — отправить)"
            aria-label="Текст комментария"
            className="w-full resize-y rounded-lg border border-[#DFE6ED] bg-white px-3 py-2 text-[13px] leading-relaxed text-[#15324B] placeholder:text-[#345064]/55 focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-500"
          />

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_EXTENSIONS}
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files, 'composer')}
          />

          {fileErrors.length > 0 && (
            <div className="mt-1.5 space-y-0.5 text-xs text-[#BA2138] dark:text-rose-400">
              {fileErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          {stagedAttachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {stagedAttachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFE6ED] bg-white px-2.5 py-1 text-xs text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[#0358A1] dark:text-sky-400" />
                  <span className="max-w-[180px] truncate font-medium">{att.name}</span>
                  <span className="text-[11px] tabular-nums text-[#345064]/75 dark:text-slate-400">
                    {formatCommentFileSize(att.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setStagedAttachments((prev) => prev.filter((a) => a.id !== att.id))
                    }
                    aria-label={`Удалить файл ${att.name}`}
                    className="cursor-pointer rounded p-0.5 text-[#345064]/75 hover:bg-rose-50 hover:text-[#BA2138] dark:text-slate-400 dark:hover:bg-rose-950/40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMentionPicker((prev) => !prev)}
                aria-pressed={showMentionPicker}
                title="Упомянуть сотрудника (@)"
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  showMentionPicker
                    ? 'border-[#0358A1] bg-[#E8EFF3] text-[#0358A1] dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'border-[#DFE6ED] bg-white text-[#345064] hover:border-[#0358A1] hover:text-[#0358A1] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300'
                }`}
              >
                <AtSign className="h-3.5 w-3.5" />
                <span>Упомянуть</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Прикрепить файл (PDF, DOCX, XLSX, PNG, JPG)"
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFE6ED] bg-white px-2.5 text-xs font-medium text-[#345064] transition-colors hover:border-[#0358A1] hover:text-[#0358A1] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span>Вложить в комментарий</span>
              </button>

              <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs text-[#345064] hover:text-[#15324B] dark:text-slate-300 dark:hover:text-slate-100">
                <input
                  type="checkbox"
                  checked={notifyUsers}
                  onChange={(e) => setNotifyUsers(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1]"
                />
                <Bell className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                <span>Уведомить участников</span>
              </label>
            </div>

            <PearlButton
              type="button"
              variant="primary"
              size="xs"
              disabled={!draft.trim() && stagedAttachments.length === 0}
              onClick={handleSubmitDraft}
              icon={<Send className="h-3.5 w-3.5" />}
              className="h-8 shrink-0 px-3"
            >
              Отправить
            </PearlButton>
          </div>

          {(recipientPreview.length > 0 || notifyUsers) && (
            <div className="mt-2 text-[11px] text-[#345064] dark:text-slate-400">
              {recipientPreview.length > 0 ? (
                <span>
                  Уведомление получат:{' '}
                  <span className="font-medium text-[#15324B] dark:text-slate-200">
                    {recipientPreview.join(', ')}
                  </span>
                </span>
              ) : (
                <span>
                  Других участников в задаче пока нет — отметьте коллегу через @ для отправки уведомления.
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
