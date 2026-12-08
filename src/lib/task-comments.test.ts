import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEYS,
  addTaskComment,
  deleteTaskComment,
  getTaskComments,
  getUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  saveTask,
  setCurrentUser,
  updateTaskComment,
} from './storage';
import { INITIAL_USERS } from './mock-data';
import {
  canDeleteTaskComment,
  canEditTaskComment,
  extractCommentMentionIds,
  getTaskCommentPermissions,
  getTaskNotificationRecipients,
  insertReplyMention,
} from './task-comments';
import type { TaskAttachment } from '../types';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  storage.setItem(STORAGE_KEYS.USERS, JSON.stringify(INITIAL_USERS));
  storage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(INITIAL_USERS[0]));
  storage.setItem(STORAGE_KEYS.TASKS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.COMMENTS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const SAMPLE_ATTACHMENT: TaskAttachment = {
  id: 'att-comm-1',
  name: 'protocol_uzk.pdf',
  size: 102400,
  type: 'application/pdf',
  uploadedAt: '2026-12-07T10:00:00.000Z',
  uploadedBy: INITIAL_USERS[1].fullName,
};

describe('task-comments helpers & storage notifications', () => {
  it('extracts unique mention ids and computes recipients without duplicates or self', () => {
    const admin = INITIAL_USERS[0];
    const op1 = INITIAL_USERS[1];
    const op2 = INITIAL_USERS[2];

    const mentions = extractCommentMentionIds(
      `Прошу проверить @${admin.fullName} и @${op2.fullName} (повтор @${admin.fullName})`,
      INITIAL_USERS
    );
    expect(mentions).toEqual([admin.id, op2.id]);

    const task = saveTask({
      title: 'ЭПБ котла',
      organizationId: 'org-1',
      taskType: 'expertiza_pb',
      authorId: admin.id,
      assigneeId: op1.id,
      assigneeIds: [op1.id, op2.id],
    });

    const recipients = getTaskNotificationRecipients(task, op1.id, [admin.id], true);
    expect(recipients.mentionIds).toEqual([admin.id]);
    expect(recipients.participantIds).toEqual([op2.id]);
  });

  it('stores comments in chronological order with attachments and notifies mentioned employees', () => {
    const admin = INITIAL_USERS[0];
    const op1 = INITIAL_USERS[1];
    const op2 = INITIAL_USERS[2];

    setCurrentUser(admin);
    const task = saveTask({
      title: 'Проверка резервуара РВС-5000',
      organizationId: 'org-1',
      taskType: 'expertiza_pb',
      authorId: admin.id,
      assigneeId: op1.id,
      assigneeIds: [op1.id, op2.id],
    });

    setCurrentUser(op1);
    const first = addTaskComment(
      task.id,
      `Готов черновик отчёта, посмотрите @${admin.fullName}`,
      [admin.id],
      { attachments: [SAMPLE_ATTACHMENT], notifyUsers: false }
    );

    const second = addTaskComment(
      task.id,
      '',
      [],
      { attachments: [{ ...SAMPLE_ATTACHMENT, id: 'att-comm-2', name: 'photo.png' }], notifyUsers: true }
    );

    expect(() => addTaskComment(task.id, '   ')).toThrow();

    const list = getTaskComments(task.id);
    expect(list.map((c) => c.id)).toEqual([first.id, second.id]);
    expect(list[0].attachments).toHaveLength(1);
    expect(list[0].authorName).toBe(op1.fullName);
    expect(list[0].createdAt).toBeTruthy();

    // Admin received mention notification from first comment AND task_comment from second comment
    const adminNotifs = getUserNotifications(admin.id);
    expect(adminNotifs).toHaveLength(2);
    expect(adminNotifs.some((n) => n.type === 'task_mention' && n.commentId === first.id)).toBe(true);
    expect(adminNotifs.some((n) => n.type === 'task_comment' && n.commentId === second.id)).toBe(true);

    // op2 received task_comment from second comment (notifyUsers: true)
    const op2Notifs = getUserNotifications(op2.id);
    expect(op2Notifs).toHaveLength(1);
    expect(op2Notifs[0].type).toBe('task_comment');
    expect(op2Notifs[0].isRead).toBe(false);

    // Sender op1 does NOT receive self-notifications
    expect(getUserNotifications(op1.id)).toHaveLength(0);

    // Marking notifications as read
    markNotificationAsRead(op2Notifs[0].id);
    expect(getUserNotifications(op2.id)[0].isRead).toBe(true);

    markAllNotificationsAsRead(admin.id);
    expect(getUserNotifications(admin.id).every((n) => n.isRead)).toBe(true);
  });

  it('enforces edit/delete permissions and notifies newly mentioned colleagues on edit', () => {
    const admin = INITIAL_USERS[0];
    const op1 = INITIAL_USERS[1];
    const op2 = INITIAL_USERS[2];
    const viewer = INITIAL_USERS[3];

    setCurrentUser(admin);
    const task = saveTask({
      title: 'Декларация ПБ',
      organizationId: 'org-1',
      taskType: 'declaration_pb',
      authorId: admin.id,
      assigneeId: op1.id,
    });

    setCurrentUser(op1);
    const comm = addTaskComment(task.id, 'Первичный комментарий');

    // Editing own comment and adding a new mention notifies op2
    const updated = updateTaskComment(
      comm.id,
      `Обновлено для @${op2.fullName}`,
      [op2.id],
      { attachments: [SAMPLE_ATTACHMENT] }
    );
    expect(updated?.updatedAt).toBeTruthy();
    expect(updated?.attachments).toHaveLength(1);
    expect(getUserNotifications(op2.id).some((n) => n.type === 'task_mention')).toBe(true);

    // Another non-author operator cannot edit or delete op1's comment
    setCurrentUser(op2);
    expect(() => updateTaskComment(comm.id, 'Чужая правка')).toThrow();
    expect(() => deleteTaskComment(comm.id)).toThrow();

    // Viewer cannot add, edit, or delete
    setCurrentUser(viewer);
    expect(() => addTaskComment(task.id, 'От наблюдателя')).toThrow();
    expect(() => updateTaskComment(comm.id, 'Правка наблюдателя')).toThrow();
    expect(() => deleteTaskComment(comm.id)).toThrow();

    // Admin CAN edit op1's comment (preserving original author) and CAN delete it
    setCurrentUser(admin);
    const adminEdited = updateTaskComment(comm.id, 'Админ поправил чужой комментарий');
    expect(adminEdited?.text).toBe('Админ поправил чужой комментарий');
    expect(adminEdited?.authorId).toBe(op1.id);
    expect(adminEdited?.authorName).toBe(op1.fullName);
    expect(deleteTaskComment(comm.id)).toBe(true);
    expect(getTaskComments(task.id)).toHaveLength(0);

    // Author can delete their own comment
    setCurrentUser(op1);
    const ownComm = addTaskComment(task.id, 'Собственный комментарий для удаления');
    expect(deleteTaskComment(ownComm.id)).toBe(true);
    expect(getTaskComments(task.id)).toHaveLength(0);
  });

  it('computes UI/storage comment permissions strictly for authors and admins', () => {
    const admin = INITIAL_USERS[0];
    const op1 = INITIAL_USERS[1];
    const op2 = INITIAL_USERS[2];
    const viewer = INITIAL_USERS[3];

    const op1Comment = { authorId: op1.id };
    const viewerAuthoredComment = { authorId: viewer.id };

    expect(getTaskCommentPermissions(op1Comment, op1)).toEqual({ canEdit: true, canDelete: true });
    expect(getTaskCommentPermissions(op1Comment, op2)).toEqual({ canEdit: false, canDelete: false });
    expect(getTaskCommentPermissions(op1Comment, admin)).toEqual({ canEdit: true, canDelete: true });
    expect(getTaskCommentPermissions(op1Comment, viewer)).toEqual({ canEdit: false, canDelete: false });
    expect(getTaskCommentPermissions(viewerAuthoredComment, viewer)).toEqual({
      canEdit: false,
      canDelete: false,
    });
    expect(canEditTaskComment(op1Comment, null)).toBe(false);
    expect(canDeleteTaskComment(null, admin)).toBe(false);
  });

  it('inserts @author mention cleanly on reply without duplicating existing mention', () => {
    const op1 = INITIAL_USERS[1];
    const op2 = INITIAL_USERS[2];

    const first = insertReplyMention('', op1.fullName);
    expect(first).toBe(`@${op1.fullName} `);
    expect(extractCommentMentionIds(first, INITIAL_USERS)).toEqual([op1.id]);

    // Repeating reply to same author does not duplicate the mention
    expect(insertReplyMention(first, op1.fullName)).toBe(`@${op1.fullName} `);

    // Replying to a second author appends cleanly with spacing
    const second = insertReplyMention(`${first}проверьте, пожалуйста`, op2.fullName);
    expect(second).toBe(`@${op1.fullName} проверьте, пожалуйста @${op2.fullName} `);
    expect(extractCommentMentionIds(second, INITIAL_USERS)).toEqual([op1.id, op2.id]);
  });
});
