import type { API, BlockAPI, ToolConfig } from '@editorjs/editorjs';

export interface ChatUserRef {
  id?: number | null;
  label: string;
  participantType?: 'human' | 'agent';
}

export interface ChatPresenceViewer extends ChatUserRef {
  username?: string;
  is_editing?: boolean;
  session_count?: number;
}

export interface ChatPresence {
  participants: ChatUserRef[];
  viewers: ChatPresenceViewer[];
  participant_count: number;
  viewer_count: number;
  online_window_seconds?: number;
}

export interface ChatAssetFile {
  url: string;
  name?: string;
  size?: number;
  extension?: string;
  mime?: string;
  kind?: string;
}

export interface ChatAttachment {
  id: string;
  type: 'image';
  file: ChatAssetFile;
  alt?: string;
  width?: number | null;
  height?: number | null;
}

export interface ChatMessage {
  id: string;
  author: ChatUserRef;
  authorRole: 'initiator' | 'participant';
  sourceType?: 'human' | 'agent' | 'system';
  text: string;
  attachments: ChatAttachment[];
  timestamp: number;
}

export interface CollabChatData {
  version: number;
  initiator: ChatUserRef | null;
  status: 'open' | 'closed';
  createdAt: number | null;
  closedAt: number | null;
  closedBy: ChatUserRef | null;
  messages: ChatMessage[];
}

export interface UploadResponseFile {
  url: string;
  name?: string;
  size?: number;
  extension?: string;
  mime?: string;
  kind?: string;
}

export interface UploadResponseFormat {
  success: number;
  file?: UploadResponseFile;
  url?: string;
}

export interface CollabChatUploader {
  uploadByFile?: (file: Blob) => Promise<UploadResponseFormat>;
  uploadByUrl?: (url: string) => Promise<UploadResponseFormat>;
}

export interface CollabChatConfig extends ToolConfig {
  uploader?: CollabChatUploader;
  getCurrentUser?: () => ChatUserRef | null;
  listMentionCandidates?: () => Promise<Array<{ id: number; label: string; username?: string; participantType?: 'human' | 'agent' }>>;
  listMentionCandidateGroups?: () => Promise<{
    groups?: Array<{ name?: string; users?: Array<{ id: number; label: string; username?: string; participantType?: 'human' | 'agent' }> }>;
    ungrouped_users?: Array<{ id: number; label: string; username?: string; participantType?: 'human' | 'agent' }>;
  }>;
  onDataChange?: (payload?: { reason: string; data: CollabChatData }) => void;
  getCurrentNoteId?: () => number | null;
  requestChatState?: (blockId: string) => Promise<CollabChatRemotePayload>;
  appendChatMessage?: (
    blockId: string,
    payload: { id?: string; text: string; attachments: ChatAttachment[] }
  ) => Promise<CollabChatRemotePayload>;
  inviteParticipants?: (
    blockId: string,
    payload: { mentions: Array<{ to_user_id: number; message?: string }> }
  ) => Promise<CollabChatRemotePayload>;
  closeChat?: (blockId: string) => Promise<CollabChatRemotePayload>;
  onRemoteStateApplied?: (payload?: CollabChatRemotePayload) => void;
  showMessage?: (message: string, type?: string) => void;
  placeholder?: string;
}

export interface CollabChatParams {
  data: CollabChatData;
  config: CollabChatConfig;
  api: API;
  readOnly: boolean;
  block: BlockAPI;
}

export interface CollabChatCSS {
  wrapper: string;
  header: string;
  headerTitle: string;
  headerTitleMain: string;
  headerMeta: string;
  invitePanel: string;
  invitePanelHidden: string;
  invitePanelTitle: string;
  invitePanelBody: string;
  invitePanelField: string;
  invitePanelLabel: string;
  invitePanelInput: string;
  invitePanelTextarea: string;
  invitePanelChips: string;
  invitePanelChip: string;
  invitePanelChipRemove: string;
  invitePanelActions: string;
  headerActions: string;
  headerBtn: string;
  headerBtnDanger: string;
  headerBtnPrimary: string;
  wrapperFullscreen: string;
  statusPill: string;
  statusClosed: string;
  statusOpen: string;
  messages: string;
  empty: string;
  emptyTitle: string;
  emptyHint: string;
  message: string;
  messageMine: string;
  messageHead: string;
  messageAuthor: string;
  messageTime: string;
  bubble: string;
  bubbleMine: string;
  bubbleText: string;
  attachments: string;
  attachment: string;
  attachmentImage: string;
  attachmentPreviewOverlay: string;
  attachmentPreviewDialog: string;
  attachmentPreviewImage: string;
  attachmentPreviewClose: string;
  composer: string;
  composerDisabled: string;
  textarea: string;
  composerActions: string;
  attachBtn: string;
  sendBtn: string;
  hiddenInput: string;
  draftList: string;
  draftItem: string;
  draftImage: string;
  draftMeta: string;
  draftRemove: string;
  mentionMenu: string;
  mentionItem: string;
  mentionItemActive: string;
  mentionMeta: string;
}

export interface CollabChatRemotePayload {
  ok?: boolean;
  note?: {
    id: number;
    revision: number;
    updated_at?: string | null;
  };
  block_id?: string;
  data?: CollabChatData;
  presence?: ChatPresence;
}
