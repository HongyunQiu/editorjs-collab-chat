import './index.css';

import { make } from '@editorjs/dom';
import type { BlockTool, SanitizerConfig } from '@editorjs/editorjs';
import type {
  ChatAttachment,
  ChatAssetFile,
  ChatMessage,
  ChatPresence,
  ChatUserRef,
  CollabChatCSS,
  CollabChatData,
  CollabChatParams,
  CollabChatRemotePayload,
  UploadResponseFormat,
} from './types';

const CHAT_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const IMAGE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
const SEND_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
const FULLSCREEN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
const EXIT_FULLSCREEN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';

type DraftAttachment = {
  id: string;
  file: File;
  previewUrl: string;
};

type MentionCandidate = {
  id: number;
  label: string;
  username?: string;
  participantType?: 'human' | 'agent';
};

type MentionCandidateGroups = {
  groups?: Array<{ name?: string; users?: MentionCandidate[] }>;
  ungrouped_users?: MentionCandidate[];
};

type MutationMode = 'local' | 'realtime';

function nowTs(): number {
  return Date.now();
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return '';
  try {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  } catch {
    return '';
  }
}

function cloneValue<T>(value: T, fallback: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return fallback;
  }
}

function normalizeUserRef(value: unknown): ChatUserRef | null {
  const src = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  if (!src) return null;
  const rawLabel = typeof src.label === 'string' ? src.label.trim() : '';
  if (!rawLabel) return null;
  const rawId = src.id == null ? null : Number(src.id);
  return {
    id: Number.isFinite(rawId) ? rawId : null,
    label: rawLabel,
    participantType: src.participantType === 'agent' ? 'agent' : 'human',
  };
}

function normalizeAssetFile(value: unknown): ChatAssetFile | null {
  const src = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  if (!src || typeof src.url !== 'string' || !src.url.trim()) return null;
  return {
    url: src.url.trim(),
    name: typeof src.name === 'string' ? src.name : undefined,
    size: Number.isFinite(Number(src.size)) ? Number(src.size) : undefined,
    extension: typeof src.extension === 'string' ? src.extension : undefined,
    mime: typeof src.mime === 'string' ? src.mime : undefined,
    kind: typeof src.kind === 'string' ? src.kind : undefined,
  };
}

function normalizeAttachment(value: unknown, index: number): ChatAttachment | null {
  const src = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  if (!src) return null;
  const file = normalizeAssetFile(src.file);
  if (!file) return null;
  return {
    id: typeof src.id === 'string' && src.id.trim() ? src.id.trim() : createId(`attachment_${index}`),
    type: 'image',
    file,
    alt: typeof src.alt === 'string' ? src.alt : '',
    width: Number.isFinite(Number(src.width)) ? Number(src.width) : null,
    height: Number.isFinite(Number(src.height)) ? Number(src.height) : null,
  };
}

function normalizeMessage(value: unknown, index: number): ChatMessage | null {
  const src = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  if (!src) return null;
  const author = normalizeUserRef(src.author) || { id: null, label: '未知用户' };
  const text = typeof src.text === 'string' ? src.text : '';
  const attachments = Array.isArray(src.attachments)
    ? src.attachments.map((item, itemIndex) => normalizeAttachment(item, itemIndex)).filter(Boolean) as ChatAttachment[]
    : [];
  if (!text.trim() && attachments.length === 0) return null;
  const ts = Number(src.timestamp);
  return {
    id: typeof src.id === 'string' && src.id.trim() ? src.id.trim() : createId(`message_${index}`),
    author,
    authorRole: src.authorRole === 'initiator' ? 'initiator' : 'participant',
    sourceType: src.sourceType === 'system' ? 'system' : (src.sourceType === 'agent' ? 'agent' : (author.participantType === 'agent' ? 'agent' : 'human')),
    text,
    attachments,
    timestamp: Number.isFinite(ts) ? ts : nowTs(),
  };
}

function parseRequestError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(message) as { error?: string };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim();
    }
  } catch {}
  return message || '操作失败';
}

export default class CollabChat implements BlockTool {
  private readOnly: boolean;
  private config;
  private data: CollabChatData;
  private css: CollabChatCSS;
  private wrapper: HTMLElement | null = null;
  private messagesEl: HTMLElement | null = null;
  private textareaEl: HTMLTextAreaElement | null = null;
  private fileInputEl: HTMLInputElement | null = null;
  private draftListEl: HTMLElement | null = null;
  private mentionMenuEl: HTMLElement | null = null;
  private endBtnEl: HTMLButtonElement | null = null;
  private inviteBtnEl: HTMLButtonElement | null = null;
  private statusEl: HTMLElement | null = null;
  private metaEl: HTMLElement | null = null;
  private invitePanelEl: HTMLElement | null = null;
  private inviteMessageEl: HTMLTextAreaElement | null = null;
  private inviteSuggestEl: HTMLElement | null = null;
  private inviteSelectedEl: HTMLElement | null = null;
  private draftAttachments: DraftAttachment[] = [];
  private isUploading = false;
  private mentionCandidates: MentionCandidate[] = [];
  private mentionMenuVisible = false;
  private mentionMenuItems: MentionCandidate[] = [];
  private mentionMenuActiveIndex = -1;
  private blockId: string;
  private pollTimer: number | null = null;
  private isPolling = false;
  private lastRemoteRevision: number | null = null;
  private fullscreenBtnEl: HTMLButtonElement | null = null;
  private isFullscreen = false;
  private fullscreenOverlayEl: HTMLDivElement | null = null;
  private wrapperParentEl: HTMLElement | null = null;
  private imagePreviewOverlayEl: HTMLDivElement | null = null;
  private imagePreviewImgEl: HTMLImageElement | null = null;
  private presence: ChatPresence | null = null;
  private invitePanelOpen = false;
  private inviteSelectedCandidates: MentionCandidate[] = [];
  private mentionCandidateGroups: MentionCandidateGroups | null = null;

  static get isReadOnlySupported(): boolean {
    return true;
  }

  static get toolbox() {
    return {
      title: '协作聊天',
      icon: CHAT_ICON,
    };
  }

  static get sanitize(): SanitizerConfig {
    return {};
  }

  static get enableLineBreaks(): boolean {
    return true;
  }

  constructor({ data, config, readOnly, block }: CollabChatParams) {
    this.readOnly = readOnly;
    this.config = config || {};
    this.data = this.normalizeData(data);
    this.blockId = block && typeof block.id === 'string' ? block.id : '';

    this.css = {
      wrapper: 'cdx-chatbot',
      wrapperFullscreen: 'cdx-chatbot--fullscreen',
      header: 'cdx-chatbot__header',
      headerTitle: 'cdx-chatbot__header-title',
      headerTitleMain: 'cdx-chatbot__header-title-main',
      headerMeta: 'cdx-chatbot__header-meta',
      invitePanel: 'cdx-chatbot__invite-panel',
      invitePanelHidden: 'cdx-chatbot__invite-panel--hidden',
      invitePanelTitle: 'cdx-chatbot__invite-panel-title',
      invitePanelBody: 'cdx-chatbot__invite-panel-body',
      invitePanelField: 'cdx-chatbot__invite-panel-field',
      invitePanelLabel: 'cdx-chatbot__invite-panel-label',
      invitePanelInput: 'cdx-chatbot__invite-panel-input',
      invitePanelTextarea: 'cdx-chatbot__invite-panel-textarea',
      invitePanelChips: 'cdx-chatbot__invite-panel-chips',
      invitePanelChip: 'cdx-chatbot__invite-panel-chip',
      invitePanelChipRemove: 'cdx-chatbot__invite-panel-chip-remove',
      invitePanelActions: 'cdx-chatbot__invite-panel-actions',
      headerActions: 'cdx-chatbot__header-actions',
      headerBtn: 'cdx-chatbot__header-btn',
      headerBtnDanger: 'cdx-chatbot__header-btn--danger',
      headerBtnPrimary: 'cdx-chatbot__header-btn--primary',
      statusPill: 'cdx-chatbot__status',
      statusClosed: 'cdx-chatbot__status--closed',
      statusOpen: 'cdx-chatbot__status--open',
      messages: 'cdx-chatbot__messages',
      empty: 'cdx-chatbot__empty',
      emptyTitle: 'cdx-chatbot__empty-title',
      emptyHint: 'cdx-chatbot__empty-hint',
      message: 'cdx-chatbot__message',
      messageMine: 'cdx-chatbot__message--mine',
      messageHead: 'cdx-chatbot__message-head',
      messageAuthor: 'cdx-chatbot__message-author',
      messageTime: 'cdx-chatbot__message-time',
      bubble: 'cdx-chatbot__bubble',
      bubbleMine: 'cdx-chatbot__bubble--mine',
      bubbleText: 'cdx-chatbot__bubble-text',
      attachments: 'cdx-chatbot__attachments',
      attachment: 'cdx-chatbot__attachment',
      attachmentImage: 'cdx-chatbot__attachment-image',
      attachmentPreviewOverlay: 'cdx-chatbot__attachment-preview-overlay',
      attachmentPreviewDialog: 'cdx-chatbot__attachment-preview-dialog',
      attachmentPreviewImage: 'cdx-chatbot__attachment-preview-image',
      attachmentPreviewClose: 'cdx-chatbot__attachment-preview-close',
      composer: 'cdx-chatbot__composer',
      composerDisabled: 'cdx-chatbot__composer--disabled',
      textarea: 'cdx-chatbot__textarea',
      composerActions: 'cdx-chatbot__composer-actions',
      attachBtn: 'cdx-chatbot__attach-btn',
      sendBtn: 'cdx-chatbot__send-btn',
      hiddenInput: 'cdx-chatbot__hidden-input',
      draftList: 'cdx-chatbot__draft-list',
      draftItem: 'cdx-chatbot__draft-item',
      draftImage: 'cdx-chatbot__draft-image',
      draftMeta: 'cdx-chatbot__draft-meta',
      draftRemove: 'cdx-chatbot__draft-remove',
      mentionMenu: 'cdx-chatbot__mention-menu',
      mentionItem: 'cdx-chatbot__mention-item',
      mentionItemActive: 'cdx-chatbot__mention-item--active',
      mentionMeta: 'cdx-chatbot__mention-meta',
    };
  }

  render(): HTMLElement {
    this.wrapper = make('div', [this.css.wrapper]) as HTMLElement;
    this.wrapper.appendChild(this.renderHeader());
    if (this.shouldRenderComposer()) {
      this.wrapper.appendChild(this.renderInvitePanel());
    }

    this.messagesEl = make('div', [this.css.messages]) as HTMLElement;
    this.wrapper.appendChild(this.messagesEl);
    this.renderMessages();

    if (this.shouldRenderComposer()) {
      this.wrapper.appendChild(this.renderComposer());
    }

    void this.loadRemoteState(true);
    this.schedulePoll();
    return this.wrapper;
  }

  save(): CollabChatData {
    return cloneValue({
      version: 2,
      initiator: this.data.initiator,
      status: this.data.status,
      createdAt: this.data.createdAt,
      closedAt: this.data.closedAt,
      closedBy: this.data.closedBy,
      messages: this.data.messages,
    }, this.data);
  }

  validate(savedData: CollabChatData): boolean {
    return !!savedData && Array.isArray(savedData.messages);
  }

  destroy(): void {
    this.stopPolling();
    this.clearDraftAttachments();
    this.hideMentionMenu();
    this.closeImagePreview();
    this.setFullscreen(false);
  }

  private normalizeData(data: Partial<CollabChatData> | undefined): CollabChatData {
    const currentUser = this.getCurrentUser();
    const src = data || {};
    const initiator = normalizeUserRef(src.initiator) || currentUser || null;
    const messages = Array.isArray(src.messages)
      ? src.messages.map((item, index) => normalizeMessage(item, index)).filter(Boolean) as ChatMessage[]
      : [];
    const createdAt = Number(src.createdAt);
    return {
      version: 2,
      initiator,
      status: src.status === 'closed' ? 'closed' : 'open',
      createdAt: Number.isFinite(createdAt) ? createdAt : (initiator ? nowTs() : null),
      closedAt: Number.isFinite(Number(src.closedAt)) ? Number(src.closedAt) : null,
      closedBy: normalizeUserRef(src.closedBy) || null,
      messages,
    };
  }

  private getCurrentUser(): ChatUserRef | null {
    try {
      const getter = this.config && typeof this.config.getCurrentUser === 'function'
        ? this.config.getCurrentUser
        : null;
      return getter ? normalizeUserRef(getter()) : null;
    } catch {
      return null;
    }
  }

  private getCurrentNoteId(): number | null {
    try {
      const getter = this.config && typeof this.config.getCurrentNoteId === 'function'
        ? this.config.getCurrentNoteId
        : null;
      const id = getter ? Number(getter()) : null;
      return Number.isFinite(id) && id! > 0 ? id! : null;
    } catch {
      return null;
    }
  }

  private isRealtimeMode(): boolean {
    return !!(
      this.blockId
      && this.getCurrentNoteId()
      && this.config
      && typeof this.config.requestChatState === 'function'
      && typeof this.config.appendChatMessage === 'function'
      && typeof this.config.closeChat === 'function'
    );
  }

  private shouldRenderComposer(): boolean {
    return this.isRealtimeMode() || !this.readOnly;
  }

  private isInitiator(user: ChatUserRef | null): boolean {
    if (!user || !this.data.initiator) return false;
    if (user.id != null && this.data.initiator.id != null) {
      return Number(user.id) === Number(this.data.initiator.id);
    }
    return String(user.label || '').trim() === String(this.data.initiator.label || '').trim();
  }

  private isComposerLocked(): boolean {
    return this.data.status === 'closed' || this.isUploading;
  }

  private renderHeader(): HTMLElement {
    const header = make('div', [this.css.header]) as HTMLElement;
    const left = make('div') as HTMLElement;
    const title = make('div', [this.css.headerTitle]) as HTMLElement;
    title.innerHTML = `${CHAT_ICON}<span class="${this.css.headerTitleMain}">协作聊天</span>`;
    if (this.shouldRenderComposer()) {
      this.inviteBtnEl = make('button', [this.css.headerBtn, this.css.headerBtnPrimary]) as HTMLButtonElement;
      this.inviteBtnEl.type = 'button';
      this.inviteBtnEl.textContent = '邀请参与者';
      this.inviteBtnEl.addEventListener('click', () => {
        this.toggleInvitePanel();
      });
      title.appendChild(this.inviteBtnEl);

      this.endBtnEl = make('button', [this.css.headerBtn, this.css.headerBtnDanger]) as HTMLButtonElement;
      this.endBtnEl.type = 'button';
      this.endBtnEl.textContent = '结束聊天';
      this.endBtnEl.addEventListener('click', () => {
        void this.endChat();
      });
      title.appendChild(this.endBtnEl);
    }
    left.appendChild(title);

    this.metaEl = make('div', [this.css.headerMeta]) as HTMLElement;
    left.appendChild(this.metaEl);

    const actions = make('div', [this.css.headerActions]) as HTMLElement;
    this.statusEl = make('span', [this.css.statusPill]) as HTMLElement;
    actions.appendChild(this.statusEl);

    this.fullscreenBtnEl = make('button', [this.css.headerBtn, this.css.headerBtnPrimary]) as HTMLButtonElement;
    this.fullscreenBtnEl.type = 'button';
    this.fullscreenBtnEl.addEventListener('click', () => {
      this.setFullscreen(!this.isFullscreen);
    });
    actions.appendChild(this.fullscreenBtnEl);

    header.appendChild(left);
    header.appendChild(actions);
    this.refreshHeader();
    return header;
  }

  private refreshHeader(): void {
    if (this.statusEl) {
      this.statusEl.textContent = this.data.status === 'closed' ? '已结束' : '进行中';
      this.statusEl.className = `${this.css.statusPill} ${this.data.status === 'closed' ? this.css.statusClosed : this.css.statusOpen}`;
    }

    if (this.metaEl) {
      const parts = [];
      if (this.data.initiator && this.data.initiator.label) {
        parts.push(`发起人：${this.data.initiator.label}`);
      }
      if (this.data.createdAt) {
        parts.push(`创建于 ${formatTime(this.data.createdAt)}`);
      }
      if (this.data.closedAt && this.data.closedBy && this.data.closedBy.label) {
        parts.push(`由 ${this.data.closedBy.label} 于 ${formatTime(this.data.closedAt)} 结束`);
      }
      if (this.presence) {
        const participantLabels = Array.isArray(this.presence.participants)
          ? this.presence.participants.map((item) => String(item && item.label ? item.label : '').trim()).filter(Boolean)
          : [];
        const viewerLabels = Array.isArray(this.presence.viewers)
          ? this.presence.viewers.map((item) => {
            const label = String(item && item.label ? item.label : '').trim();
            if (!label) return '';
            return item && item.is_editing ? `${label}(编辑中)` : label;
          }).filter(Boolean)
          : [];
        parts.push(`参与者：${participantLabels.length ? participantLabels.join('、') : '暂无'}`);
        parts.push(`观看者：${viewerLabels.length ? viewerLabels.join('、') : '暂无'}`);
      }
      this.metaEl.textContent = parts.join('  ·  ');
    }

    if (this.endBtnEl) {
      const me = this.getCurrentUser();
      const canEnd = this.data.status === 'open' && this.isInitiator(me) && !this.isUploading;
      this.endBtnEl.disabled = !canEnd;
      this.endBtnEl.title = canEnd ? '仅发起人可结束聊天' : '只有发起人可以结束聊天';
    }

    if (this.inviteBtnEl) {
      const disabled = this.data.status === 'closed' || this.isUploading;
      this.inviteBtnEl.disabled = disabled;
      this.inviteBtnEl.title = disabled ? '聊天已结束或正在处理中' : '通过 @ 提及能力邀请参与者';
      this.inviteBtnEl.textContent = this.invitePanelOpen ? '收起邀请' : '邀请参与者';
    }

    if (this.fullscreenBtnEl) {
      this.fullscreenBtnEl.innerHTML = this.isFullscreen ? EXIT_FULLSCREEN_ICON : FULLSCREEN_ICON;
      this.fullscreenBtnEl.title = this.isFullscreen ? '退出全屏' : '全屏显示';
      this.fullscreenBtnEl.setAttribute('aria-label', this.isFullscreen ? '退出全屏' : '全屏显示');
    }
  }

  private renderInvitePanel(): HTMLElement {
    const panel = make('div', [this.css.invitePanel, this.css.invitePanelHidden]) as HTMLElement;
    this.invitePanelEl = panel;

    const title = make('div', [this.css.invitePanelTitle]) as HTMLElement;
    title.textContent = '邀请参与者';
    panel.appendChild(title);

    const body = make('div', [this.css.invitePanelBody]) as HTMLElement;

    const participantsField = make('div', [this.css.invitePanelField]) as HTMLElement;
    const participantsLabel = make('label', [this.css.invitePanelLabel]) as HTMLElement;
    participantsLabel.textContent = '点击成员即可加入邀请';
    this.inviteSelectedEl = make('div', [this.css.invitePanelChips]) as HTMLElement;
    participantsField.appendChild(participantsLabel);
    participantsField.appendChild(this.inviteSelectedEl);
    body.appendChild(participantsField);

    this.inviteSuggestEl = make('div', [this.css.mentionMenu]) as HTMLElement;
    this.inviteSuggestEl.hidden = true;
    body.appendChild(this.inviteSuggestEl);

    const messageField = make('div', [this.css.invitePanelField]) as HTMLElement;
    const messageLabel = make('label', [this.css.invitePanelLabel]) as HTMLElement;
    messageLabel.textContent = '邀请说明';
    this.inviteMessageEl = document.createElement('textarea');
    this.inviteMessageEl.className = `${this.css.invitePanelInput} ${this.css.invitePanelTextarea}`;
    this.inviteMessageEl.placeholder = '可选，发送给被邀请人的说明';
    this.inviteMessageEl.rows = 3;
    this.inviteMessageEl.addEventListener('input', () => {
      this.autoResizeTextarea(this.inviteMessageEl);
    });
    messageField.appendChild(messageLabel);
    messageField.appendChild(this.inviteMessageEl);
    body.appendChild(messageField);

    const actions = make('div', [this.css.invitePanelActions]) as HTMLElement;
    const cancelBtn = make('button', [this.css.headerBtn]) as HTMLButtonElement;
    cancelBtn.type = 'button';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', () => this.closeInvitePanel());
    const sendBtn = make('button', [this.css.headerBtn, this.css.headerBtnPrimary]) as HTMLButtonElement;
    sendBtn.type = 'button';
    sendBtn.textContent = '发送邀请';
    sendBtn.addEventListener('click', () => {
      void this.submitInviteParticipants();
    });
    actions.appendChild(cancelBtn);
    actions.appendChild(sendBtn);
    body.appendChild(actions);

    panel.appendChild(body);
    this.renderInviteSelectedCandidates();
    return panel;
  }

  private renderMessages(): void {
    if (!this.messagesEl) return;
    this.messagesEl.innerHTML = '';

    if (!this.data.messages.length) {
      const empty = make('div', [this.css.empty]) as HTMLElement;
      const title = make('div', [this.css.emptyTitle]) as HTMLElement;
      title.textContent = '这里还没有消息';
      const hint = make('div', [this.css.emptyHint]) as HTMLElement;
      hint.textContent = '下方可输入文字、上传图片，或直接粘贴图片到输入区。';
      empty.appendChild(title);
      empty.appendChild(hint);
      this.messagesEl.appendChild(empty);
      return;
    }

    const me = this.getCurrentUser();
    this.data.messages.forEach((message) => {
      const isMine = !!me && (
        (me.id != null && message.author.id != null && Number(me.id) === Number(message.author.id))
        || String(me.label || '').trim() === String(message.author.label || '').trim()
      );
      this.messagesEl!.appendChild(this.renderMessage(message, isMine));
    });

    requestAnimationFrame(() => {
      if (this.messagesEl) this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    });
  }

  private renderMessage(message: ChatMessage, isMine: boolean): HTMLElement {
    const wrapperClasses = [this.css.message];
    if (isMine) wrapperClasses.push(this.css.messageMine);
    const wrapper = make('div', wrapperClasses) as HTMLElement;
    const head = make('div', [this.css.messageHead]) as HTMLElement;
    const author = make('span', [this.css.messageAuthor]) as HTMLElement;
    const suffixParts = [];
    if (message.authorRole === 'initiator') suffixParts.push('发起人');
    if (message.author && message.author.participantType === 'agent') suffixParts.push('机器人');
    author.textContent = suffixParts.length ? `${message.author.label} · ${suffixParts.join(' · ')}` : message.author.label;
    const time = make('span', [this.css.messageTime]) as HTMLElement;
    time.textContent = formatTime(message.timestamp);
    head.appendChild(author);
    head.appendChild(time);

    const bubbleClasses = [this.css.bubble];
    if (isMine) bubbleClasses.push(this.css.bubbleMine);
    const bubble = make('div', bubbleClasses) as HTMLElement;
    if (message.text.trim()) {
      const text = make('div', [this.css.bubbleText]) as HTMLElement;
      text.innerHTML = escapeHtml(message.text).replace(/\n/g, '<br>');
      bubble.appendChild(text);
    }

    if (message.attachments.length) {
      const attachments = make('div', [this.css.attachments]) as HTMLElement;
      message.attachments.forEach((attachment) => {
        const item = make('div', [this.css.attachment]) as HTMLElement;
        const image = document.createElement('img');
        image.className = this.css.attachmentImage;
        image.src = attachment.file.url;
        image.alt = attachment.alt || attachment.file.name || 'chat-image';
        image.loading = 'lazy';
        image.addEventListener('click', () => {
          this.openImagePreview(attachment.file.url, image.alt);
        });
        item.appendChild(image);
        attachments.appendChild(item);
      });
      bubble.appendChild(attachments);
    }

    wrapper.appendChild(head);
    wrapper.appendChild(bubble);
    return wrapper;
  }

  private renderComposer(): HTMLElement {
    const outer = make('div') as HTMLElement;

    this.draftListEl = make('div', [this.css.draftList]) as HTMLElement;
    outer.appendChild(this.draftListEl);

    const composer = make('div', [this.css.composer]) as HTMLElement;
    if (this.isComposerLocked()) composer.classList.add(this.css.composerDisabled);

    this.textareaEl = document.createElement('textarea');
    this.textareaEl.className = this.css.textarea;
    this.textareaEl.placeholder = this.config.placeholder || '输入消息，Enter 发送，Shift+Enter 换行';
    this.textareaEl.rows = 1;
    this.textareaEl.disabled = this.isComposerLocked();
    this.textareaEl.addEventListener('input', () => {
      this.autoResizeTextarea();
      this.updateMentionMenu();
      if (!this.isRealtimeMode()) this.emitDataChange('draft-input');
    });
    this.textareaEl.addEventListener('keydown', (event) => {
      if (this.handleMentionKeydown(event)) return;
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        void this.sendMessage();
      }
    });
    this.textareaEl.addEventListener('blur', () => {
      window.setTimeout(() => this.hideMentionMenu(), 120);
    });
    this.textareaEl.addEventListener('focus', () => {
      void this.ensureMentionCandidatesLoaded();
      this.updateMentionMenu();
    });
    this.textareaEl.addEventListener('paste', (event) => {
      void this.handlePaste(event);
    });

    const actions = make('div', [this.css.composerActions]) as HTMLElement;

    const attachBtn = make('button', [this.css.attachBtn]) as HTMLButtonElement;
    attachBtn.type = 'button';
    attachBtn.innerHTML = IMAGE_ICON;
    attachBtn.title = '添加图片';
    attachBtn.disabled = this.isComposerLocked();
    attachBtn.addEventListener('click', () => {
      this.fileInputEl?.click();
    });

    const sendBtn = make('button', [this.css.sendBtn]) as HTMLButtonElement;
    sendBtn.type = 'button';
    sendBtn.innerHTML = SEND_ICON;
    sendBtn.title = '发送';
    sendBtn.disabled = this.isComposerLocked();
    sendBtn.addEventListener('click', () => {
      void this.sendMessage();
    });

    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.accept = 'image/*';
    this.fileInputEl.multiple = true;
    this.fileInputEl.className = this.css.hiddenInput;
    this.fileInputEl.disabled = this.isComposerLocked();
    this.fileInputEl.addEventListener('change', () => {
      const files = Array.from(this.fileInputEl?.files || []);
      void this.addDraftFiles(files);
      if (this.fileInputEl) this.fileInputEl.value = '';
    });

    composer.appendChild(this.textareaEl);
    actions.appendChild(attachBtn);
    actions.appendChild(sendBtn);
    composer.appendChild(actions);

    outer.appendChild(composer);
    outer.appendChild(this.fileInputEl);
    this.mentionMenuEl = make('div', [this.css.mentionMenu]) as HTMLElement;
    this.mentionMenuEl.hidden = true;
    outer.appendChild(this.mentionMenuEl);

    this.renderDraftAttachments();
    void this.ensureMentionCandidatesLoaded();
    return outer;
  }

  private autoResizeTextarea(target?: HTMLTextAreaElement | null): void {
    const el = target || this.textareaEl;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }

  private async handlePaste(event: ClipboardEvent): Promise<void> {
    if (this.isComposerLocked()) return;
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const files = Array.from(clipboard.files || []).filter((file) => /^image\//i.test(file.type));
    if (!files.length) return;
    event.preventDefault();
    const text = clipboard.getData('text/plain');
    if (text && this.textareaEl) {
      const start = this.textareaEl.selectionStart || 0;
      const end = this.textareaEl.selectionEnd || 0;
      const value = this.textareaEl.value || '';
      this.textareaEl.value = value.slice(0, start) + text + value.slice(end);
      const nextPos = start + text.length;
      this.textareaEl.selectionStart = nextPos;
      this.textareaEl.selectionEnd = nextPos;
      this.autoResizeTextarea();
      this.updateMentionMenu();
    }
    await this.addDraftFiles(files);
  }

  private async addDraftFiles(files: File[]): Promise<void> {
    if (!files.length || this.isComposerLocked()) return;
    files.forEach((file) => {
      const previewUrl = URL.createObjectURL(file);
      this.draftAttachments.push({
        id: createId('draft'),
        file,
        previewUrl,
      });
    });
    this.renderDraftAttachments();
    if (!this.isRealtimeMode()) this.emitDataChange('draft-attachments');
  }

  private renderDraftAttachments(): void {
    if (!this.draftListEl) return;
    this.draftListEl.innerHTML = '';
    if (!this.draftAttachments.length) return;

    this.draftAttachments.forEach((draft) => {
      const item = make('div', [this.css.draftItem]) as HTMLElement;
      const image = document.createElement('img');
      image.className = this.css.draftImage;
      image.src = draft.previewUrl;
      image.alt = draft.file.name || 'draft-image';

      const meta = make('div', [this.css.draftMeta]) as HTMLElement;
      meta.textContent = draft.file.name || '未命名图片';

      const remove = make('button', [this.css.draftRemove]) as HTMLButtonElement;
      remove.type = 'button';
      remove.textContent = '移除';
      remove.disabled = this.isComposerLocked();
      remove.addEventListener('click', () => {
        this.removeDraftAttachment(draft.id);
      });

      item.appendChild(image);
      item.appendChild(meta);
      item.appendChild(remove);
      this.draftListEl!.appendChild(item);
    });
  }

  private removeDraftAttachment(id: string): void {
    const index = this.draftAttachments.findIndex((item) => item.id === id);
    if (index === -1) return;
    const [removed] = this.draftAttachments.splice(index, 1);
    try {
      URL.revokeObjectURL(removed.previewUrl);
    } catch {}
    this.renderDraftAttachments();
    if (!this.isRealtimeMode()) this.emitDataChange('draft-attachments-remove');
  }

  private async sendMessage(): Promise<void> {
    if (this.isComposerLocked() || !this.textareaEl) return;
    const text = String(this.textareaEl.value || '');
    const trimmedText = text.trim();
    if (!trimmedText && this.draftAttachments.length === 0) return;

    const me = this.getCurrentUser() || this.data.initiator || { id: null, label: '当前用户' };
    if (!this.data.initiator) {
      this.data.initiator = me;
      this.data.createdAt = this.data.createdAt || nowTs();
    }

    this.isUploading = true;
    this.toggleComposerDisabled(true);
    try {
      const attachments = await this.uploadDraftAttachments();
      const mode: MutationMode = this.isRealtimeMode() ? 'realtime' : 'local';
      if (mode === 'realtime') {
        const payload = await this.config.appendChatMessage!(this.blockId, {
          id: createId('message'),
          text: trimmedText,
          attachments,
        });
        this.applyRemotePayload(payload);
      } else {
        const message: ChatMessage = {
          id: createId('message'),
          author: me,
          authorRole: this.isInitiator(me) ? 'initiator' : 'participant',
          text: trimmedText,
          attachments,
          timestamp: nowTs(),
        };
        this.data.messages.push(message);
        this.emitDataChange('message-send');
      }

      this.textareaEl.value = '';
      this.autoResizeTextarea();
      this.hideMentionMenu();
      this.clearDraftAttachments();
      this.renderMessages();
      this.refreshHeader();
    } catch (err) {
      this.showMessage(parseRequestError(err), 'error');
    } finally {
      this.isUploading = false;
      this.toggleComposerDisabled(false);
    }
  }

  private async uploadDraftAttachments(): Promise<ChatAttachment[]> {
    const uploader = this.config && this.config.uploader;
    if (!this.draftAttachments.length) return [];
    if (!uploader || typeof uploader.uploadByFile !== 'function') {
      throw new Error('未配置图片上传器，无法发送图片消息');
    }
    const result: ChatAttachment[] = [];
    for (const draft of this.draftAttachments) {
      const response = await uploader.uploadByFile(draft.file);
      const file = this.pickUploadedFile(response, draft.file);
      result.push({
        id: createId('attachment'),
        type: 'image',
        file,
        alt: draft.file.name || '',
        width: null,
        height: null,
      });
    }
    return result;
  }

  private pickUploadedFile(response: UploadResponseFormat, originalFile: File): ChatAssetFile {
    const src = response && response.file && typeof response.file.url === 'string'
      ? response.file
      : (response && typeof response.url === 'string' ? { url: response.url } : null);
    if (!src || !src.url) {
      throw new Error('图片上传失败');
    }
    return {
      url: src.url,
      name: src.name || originalFile.name || 'image',
      size: Number.isFinite(Number(src.size)) ? Number(src.size) : originalFile.size,
      extension: src.extension,
      mime: src.mime || originalFile.type,
      kind: src.kind || 'image',
    };
  }

  private clearDraftAttachments(): void {
    this.draftAttachments.forEach((draft) => {
      try {
        URL.revokeObjectURL(draft.previewUrl);
      } catch {}
    });
    this.draftAttachments = [];
    this.renderDraftAttachments();
  }

  private toggleComposerDisabled(disabled: boolean): void {
    const locked = disabled || this.data.status === 'closed';
    if (this.textareaEl) this.textareaEl.disabled = locked;
    if (this.fileInputEl) this.fileInputEl.disabled = locked;
    if (this.wrapper) {
      const composer = this.wrapper.querySelector(`.${this.css.composer}`);
      if (composer) composer.classList.toggle(this.css.composerDisabled, locked);
      const buttons = composer ? composer.querySelectorAll('button') : [];
      buttons.forEach((button) => {
        (button as HTMLButtonElement).disabled = locked;
      });
    }
    if (this.endBtnEl) {
      const me = this.getCurrentUser();
      const canEnd = !locked && this.data.status === 'open' && this.isInitiator(me);
      this.endBtnEl.disabled = !canEnd;
    }
  }

  private async endChat(): Promise<void> {
    const me = this.getCurrentUser();
    if (!this.isInitiator(me) || this.data.status === 'closed' || this.isUploading) return;

    this.isUploading = true;
    this.toggleComposerDisabled(true);
    try {
      if (this.isRealtimeMode()) {
        const payload = await this.config.closeChat!(this.blockId);
        this.applyRemotePayload(payload);
      } else {
        this.data.status = 'closed';
        this.data.closedAt = nowTs();
        this.data.closedBy = me;
        this.emitDataChange('chat-end');
      }
      this.refreshHeader();
      this.renderMessages();
    } catch (err) {
      this.showMessage(parseRequestError(err), 'error');
    } finally {
      this.isUploading = false;
      this.toggleComposerDisabled(false);
    }
  }

  private toggleInvitePanel(): void {
    if (this.invitePanelOpen) {
      this.closeInvitePanel();
      return;
    }
    this.invitePanelOpen = true;
    if (this.invitePanelEl) {
      this.invitePanelEl.classList.remove(this.css.invitePanelHidden);
    }
    this.refreshHeader();
    void this.ensureMentionCandidatesLoaded().then(() => {
      this.renderInviteCandidateList();
      if (this.inviteMessageEl) {
        this.inviteMessageEl.value = this.buildDefaultInviteMessage();
        this.autoResizeTextarea(this.inviteMessageEl);
      }
    });
  }

  private closeInvitePanel(): void {
    this.invitePanelOpen = false;
    if (this.invitePanelEl) {
      this.invitePanelEl.classList.add(this.css.invitePanelHidden);
    }
    if (this.inviteMessageEl) {
      this.inviteMessageEl.value = '';
      this.autoResizeTextarea(this.inviteMessageEl);
    }
    this.inviteSelectedCandidates = [];
    this.renderInviteSelectedCandidates();
    if (this.inviteSuggestEl) {
      this.inviteSuggestEl.hidden = true;
      this.inviteSuggestEl.innerHTML = '';
    }
    this.refreshHeader();
  }

  private getCurrentNoteTitleText(): string {
    try {
      if (typeof document === 'undefined') return '';
      const input = document.getElementById('note-title') as HTMLInputElement | null;
      return input && typeof input.value === 'string' ? input.value.trim() : '';
    } catch {
      return '';
    }
  }

  private buildDefaultInviteMessage(): string {
    const title = this.getCurrentNoteTitleText() || '未命名笔记';
    return `邀请参加某某《${title}》的会议`;
  }

  private renderInviteSelectedCandidates(): void {
    if (!this.inviteSelectedEl) return;
    this.inviteSelectedEl.innerHTML = '';
    this.inviteSelectedCandidates.forEach((item) => {
      const chip = make('span', [this.css.invitePanelChip]) as HTMLElement;
      chip.textContent = item.label;
      const remove = make('button', [this.css.invitePanelChipRemove]) as HTMLButtonElement;
      remove.type = 'button';
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        this.inviteSelectedCandidates = this.inviteSelectedCandidates.filter((entry) => Number(entry.id) !== Number(item.id));
        this.renderInviteSelectedCandidates();
        this.renderInviteCandidateList();
      });
      chip.appendChild(remove);
      this.inviteSelectedEl!.appendChild(chip);
    });
  }

  private renderInviteCandidateList(): void {
    if (!this.inviteSuggestEl) return;
    const selectedIds = new Set(this.inviteSelectedCandidates.map((item) => Number(item.id)));
    this.inviteSuggestEl.innerHTML = '';
    this.inviteSuggestEl.hidden = false;

    const groups = this.mentionCandidateGroups && Array.isArray(this.mentionCandidateGroups.groups)
      ? this.mentionCandidateGroups.groups
      : [];
    const ungrouped = this.mentionCandidateGroups && Array.isArray(this.mentionCandidateGroups.ungrouped_users)
      ? this.mentionCandidateGroups.ungrouped_users
      : (Array.isArray(this.mentionCandidates) ? this.mentionCandidates : []);

    let hasAny = false;
    const appendGroup = (title: string, users: MentionCandidate[]) => {
      const available = (Array.isArray(users) ? users : []).filter((item) => {
        const id = Number(item && item.id);
        return Number.isFinite(id) && id > 0 && !selectedIds.has(id);
      });
      if (!available.length) return;
      hasAny = true;
      const row = make('div') as HTMLElement;
      row.className = 'cdx-chatbot__mention-group-row';
      const groupName = make('div') as HTMLElement;
      groupName.className = 'cdx-chatbot__mention-group-name';
      groupName.textContent = title;
      const usersWrap = make('div') as HTMLElement;
      usersWrap.className = 'cdx-chatbot__mention-group-users';
      available.forEach((item) => {
        const button = make('button') as HTMLButtonElement;
        button.type = 'button';
        button.className = 'cdx-chatbot__mention-board-item';
        const suffix = item.username ? ` @${item.username}` : '';
        button.textContent = `${item.label}${suffix}`;
        button.addEventListener('click', () => {
          const exists = this.inviteSelectedCandidates.some((entry) => Number(entry.id) === Number(item.id));
          if (!exists) {
            this.inviteSelectedCandidates.push(item);
            this.renderInviteSelectedCandidates();
            this.renderInviteCandidateList();
          }
        });
        usersWrap.appendChild(button);
      });
      row.appendChild(groupName);
      row.appendChild(usersWrap);
      this.inviteSuggestEl!.appendChild(row);
    };

    groups.forEach((group) => {
      appendGroup(
        group && group.name ? String(group.name) : '未命名群组',
        Array.isArray(group && group.users) ? group.users as MentionCandidate[] : []
      );
    });
    appendGroup('未分组人员', Array.isArray(ungrouped) ? ungrouped : []);

    if (!hasAny) {
      const empty = make('div', [this.css.emptyHint]) as HTMLElement;
      empty.textContent = '没有可邀请的成员，或这些成员已经加入当前邀请。';
      this.inviteSuggestEl.appendChild(empty);
      return;
    }
  }

  private buildInvitePayload(): { mentions: Array<{ to_user_id: number; message?: string }> } | null {
    const message = this.inviteMessageEl ? String(this.inviteMessageEl.value || '').trim() : '';
    const ids = new Set<number>();
    const mentions = this.inviteSelectedCandidates
      .map((item) => Number(item && item.id))
      .filter((id) => Number.isFinite(id) && id > 0 && !ids.has(id) && !!ids.add(id))
      .map((to_user_id) => ({ to_user_id, message }));
    return mentions.length ? { mentions } : null;
  }

  private async submitInviteParticipants(): Promise<void> {
    if (this.data.status === 'closed' || this.isUploading || !this.isRealtimeMode() || !this.config.inviteParticipants) return;
    const payloadBody = this.buildInvitePayload();
    if (!payloadBody || !payloadBody.mentions.length) {
      this.showMessage('请先从下拉面板中选择至少一位参与者。', 'warning');
      return;
    }
    this.isUploading = true;
    this.toggleComposerDisabled(true);
    try {
      const payload = await this.config.inviteParticipants(this.blockId, payloadBody);
      this.applyRemotePayload(payload);
      this.refreshHeader();
      this.showMessage(`已发送 ${payloadBody.mentions.length} 个邀请`, 'success');
      this.closeInvitePanel();
    } catch (err) {
      this.showMessage(parseRequestError(err), 'error');
    } finally {
      this.isUploading = false;
      this.toggleComposerDisabled(false);
    }
  }

  private emitDataChange(reason: string): void {
    try {
      if (this.config && typeof this.config.onDataChange === 'function') {
        this.config.onDataChange({ reason, data: this.save() });
      }
    } catch {}
  }

  private async ensureMentionCandidatesLoaded(): Promise<void> {
    if (this.mentionCandidates.length > 0 && this.mentionCandidateGroups) return;
    try {
      const loader = this.config && typeof this.config.listMentionCandidates === 'function'
        ? this.config.listMentionCandidates
        : null;
      const groupsLoader = this.config && typeof this.config.listMentionCandidateGroups === 'function'
        ? this.config.listMentionCandidateGroups
        : null;
      if (groupsLoader) {
        const grouped = await groupsLoader();
        this.mentionCandidateGroups = grouped || { groups: [], ungrouped_users: [] };
      }
      if (!loader) return;
      const list = await loader();
      this.mentionCandidates = Array.isArray(list)
        ? list.filter((item) => item && typeof item.label === 'string' && item.label.trim())
        : [];
    } catch {}
  }

  private getMentionQueryState(): { query: string; start: number } | null {
    if (!this.textareaEl) return null;
    const value = String(this.textareaEl.value || '');
    const caret = typeof this.textareaEl.selectionStart === 'number' ? this.textareaEl.selectionStart : value.length;
    const before = value.slice(0, caret);
    const match = before.match(/(?:^|\s)@([^\s@]{0,40})$/);
    if (!match || typeof match.index !== 'number') return null;
    const token = match[0];
    const atOffset = token.lastIndexOf('@');
    if (atOffset < 0) return null;
    return {
      query: match[1] || '',
      start: match.index + atOffset
    };
  }

  private updateMentionMenu(): void {
    if (!this.textareaEl || !this.mentionMenuEl) return;
    const state = this.getMentionQueryState();
    if (!state) {
      this.hideMentionMenu();
      return;
    }

    const query = state.query.trim().toLowerCase();
    const all = Array.isArray(this.mentionCandidates) ? this.mentionCandidates.slice() : [];
    const filtered = all.filter((item) => {
      const label = String(item.label || '').toLowerCase();
      const username = String(item.username || '').toLowerCase();
      if (!query) return true;
      return label.includes(query) || username.includes(query);
    }).sort((a, b) => {
      const aAgent = a.participantType === 'agent' ? 0 : 1;
      const bAgent = b.participantType === 'agent' ? 0 : 1;
      if (aAgent !== bAgent) return aAgent - bAgent;
      return String(a.label || '').localeCompare(String(b.label || ''), 'zh-CN');
    }).slice(0, 6);

    if (!filtered.length) {
      this.hideMentionMenu();
      return;
    }

    this.mentionMenuItems = filtered;
    this.mentionMenuVisible = true;
    if (this.mentionMenuActiveIndex < 0 || this.mentionMenuActiveIndex >= filtered.length) {
      this.mentionMenuActiveIndex = 0;
    }
    this.renderMentionMenu();
  }

  private renderMentionMenu(): void {
    if (!this.mentionMenuEl) return;
    if (!this.mentionMenuVisible || !this.mentionMenuItems.length) {
      this.hideMentionMenu();
      return;
    }

    this.mentionMenuEl.innerHTML = '';
    this.mentionMenuEl.hidden = false;
    this.mentionMenuItems.forEach((item, index) => {
      const buttonClasses = [this.css.mentionItem];
      if (index === this.mentionMenuActiveIndex) {
        buttonClasses.push(this.css.mentionItemActive);
      }
      const button = make('button', buttonClasses) as HTMLButtonElement;
      button.type = 'button';
      const meta = item.participantType === 'agent'
        ? `机器人${item.username ? ` · @${item.username}` : ''}`
        : (item.username ? `成员 · @${item.username}` : '成员');
      button.innerHTML = `<span>${escapeHtml(item.label)}</span><span class="${this.css.mentionMeta}">${escapeHtml(meta)}</span>`;
      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        this.applyMentionCandidate(item);
      });
      this.mentionMenuEl!.appendChild(button);
    });
  }

  private hideMentionMenu(): void {
    this.mentionMenuVisible = false;
    this.mentionMenuItems = [];
    this.mentionMenuActiveIndex = -1;
    if (this.mentionMenuEl) {
      this.mentionMenuEl.hidden = true;
      this.mentionMenuEl.innerHTML = '';
    }
  }

  private handleMentionKeydown(event: KeyboardEvent): boolean {
    if (!this.mentionMenuVisible || !this.mentionMenuItems.length) return false;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.mentionMenuActiveIndex = (this.mentionMenuActiveIndex + 1) % this.mentionMenuItems.length;
      this.renderMentionMenu();
      return true;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.mentionMenuActiveIndex = (this.mentionMenuActiveIndex - 1 + this.mentionMenuItems.length) % this.mentionMenuItems.length;
      this.renderMentionMenu();
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.hideMentionMenu();
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      const item = this.mentionMenuItems[this.mentionMenuActiveIndex];
      if (!item) return false;
      event.preventDefault();
      this.applyMentionCandidate(item);
      return true;
    }
    return false;
  }

  private applyMentionCandidate(item: MentionCandidate): void {
    if (!this.textareaEl) return;
    const state = this.getMentionQueryState();
    if (!state) return;
    const value = String(this.textareaEl.value || '');
    const caret = typeof this.textareaEl.selectionStart === 'number' ? this.textareaEl.selectionStart : value.length;
    const insertion = `@${item.label} `;
    this.textareaEl.value = value.slice(0, state.start) + insertion + value.slice(caret);
    const nextPos = state.start + insertion.length;
    this.textareaEl.focus();
    this.textareaEl.selectionStart = nextPos;
    this.textareaEl.selectionEnd = nextPos;
    this.autoResizeTextarea();
    this.hideMentionMenu();
  }

  private applyRemotePayload(payload?: CollabChatRemotePayload | null): void {
    if (!payload || !payload.data) return;
    this.data = this.normalizeData(payload.data);
    this.presence = payload && payload.presence ? payload.presence : null;
    const revision = payload.note ? Number(payload.note.revision) : null;
    if (revision != null && Number.isFinite(revision)) {
      this.lastRemoteRevision = revision;
    }
    try {
      if (this.config && typeof this.config.onRemoteStateApplied === 'function') {
        this.config.onRemoteStateApplied(payload);
      }
    } catch {}
  }

  private async loadRemoteState(silent: boolean): Promise<void> {
    if (!this.isRealtimeMode() || this.isPolling) return;
    this.isPolling = true;
    try {
      const payload = await this.config.requestChatState!(this.blockId);
      const revision = payload && payload.note ? Number(payload.note.revision) : null;
      if (Number.isFinite(revision) && this.lastRemoteRevision != null && revision === this.lastRemoteRevision) {
        try {
          if (this.config && typeof this.config.onRemoteStateApplied === 'function') {
            this.config.onRemoteStateApplied(payload);
          }
        } catch {}
        return;
      }
      this.applyRemotePayload(payload);
      this.refreshHeader();
      this.renderMessages();
      this.toggleComposerDisabled(this.isUploading);
    } catch (err) {
      if (!silent) {
        this.showMessage(parseRequestError(err), 'error');
      }
    } finally {
      this.isPolling = false;
    }
  }

  private schedulePoll(delay?: number): void {
    if (!this.isRealtimeMode()) return;
    this.stopPolling();
    const ms = typeof delay === 'number'
      ? delay
      : (typeof document !== 'undefined' && document.hidden ? 8000 : 2500);
    this.pollTimer = window.setTimeout(async () => {
      await this.loadRemoteState(true);
      this.schedulePoll();
    }, Math.max(1200, ms));
  }

  private stopPolling(): void {
    if (this.pollTimer != null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private showMessage(message: string, type?: string): void {
    if (!message) return;
    try {
      if (this.config && typeof this.config.showMessage === 'function') {
        this.config.showMessage(message, type || 'info');
        return;
      }
    } catch {}
    try {
      window.alert(message);
    } catch {}
  }

  private openImagePreview(url: string, alt: string): void {
    if (!url || typeof document === 'undefined') return;
    if (!this.imagePreviewOverlayEl) {
      const overlay = document.createElement('div');
      overlay.className = this.css.attachmentPreviewOverlay;

      const dialog = document.createElement('div');
      dialog.className = this.css.attachmentPreviewDialog;
      dialog.addEventListener('click', (event) => event.stopPropagation());

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = this.css.attachmentPreviewClose;
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', () => this.closeImagePreview());

      const image = document.createElement('img');
      image.className = this.css.attachmentPreviewImage;

      dialog.appendChild(closeBtn);
      dialog.appendChild(image);
      overlay.appendChild(dialog);
      overlay.addEventListener('click', () => this.closeImagePreview());

      this.imagePreviewOverlayEl = overlay;
      this.imagePreviewImgEl = image;
    }

    if (this.imagePreviewImgEl) {
      this.imagePreviewImgEl.src = url;
      this.imagePreviewImgEl.alt = alt || 'chat-image-preview';
    }

    if (!this.imagePreviewOverlayEl.parentNode) {
      document.body.appendChild(this.imagePreviewOverlayEl);
    }
    document.addEventListener('keydown', this.handleImagePreviewEscape);
    this.syncBodyScrollLock();
  }

  private closeImagePreview(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.handleImagePreviewEscape);
    }
    if (this.imagePreviewOverlayEl && this.imagePreviewOverlayEl.parentNode) {
      this.imagePreviewOverlayEl.parentNode.removeChild(this.imagePreviewOverlayEl);
    }
    this.syncBodyScrollLock();
  }

  private handleImagePreviewEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      this.closeImagePreview();
    }
  };

  private syncBodyScrollLock(): void {
    if (typeof document === 'undefined') return;
    try {
      document.body.style.overflow = (this.isFullscreen || !!(this.imagePreviewOverlayEl && this.imagePreviewOverlayEl.parentNode))
        ? 'hidden'
        : '';
    } catch {}
  }

  private setFullscreen(enabled: boolean): void {
    if (!this.wrapper || typeof document === 'undefined') {
      return;
    }
    if (enabled) {
      if (this.isFullscreen) {
        this.refreshHeader();
        return;
      }
      if (!this.wrapperParentEl) {
        this.wrapperParentEl = this.wrapper.parentElement;
      }
      const overlay = document.createElement('div');
      overlay.className = this.css.wrapperFullscreen;
      overlay.appendChild(this.wrapper);
      document.body.appendChild(overlay);
      this.fullscreenOverlayEl = overlay;
      this.isFullscreen = true;
      this.syncBodyScrollLock();
    } else {
      if (!this.isFullscreen) {
        this.refreshHeader();
        return;
      }
      if (this.wrapperParentEl && this.wrapper.parentElement !== this.wrapperParentEl) {
        this.wrapperParentEl.appendChild(this.wrapper);
      }
      if (this.fullscreenOverlayEl && this.fullscreenOverlayEl.parentNode) {
        this.fullscreenOverlayEl.parentNode.removeChild(this.fullscreenOverlayEl);
      }
      this.fullscreenOverlayEl = null;
      this.isFullscreen = false;
      this.syncBodyScrollLock();
    }
    this.refreshHeader();
  }
}
