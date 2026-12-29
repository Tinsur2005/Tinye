const PROFILE_API = '/apis/uc.api.halo.run/v1alpha1/users/-';
const USER_CONSOLE_API = '/apis/api.console.halo.run/v1alpha1/users';
const AUTH_PROVIDERS_API = '/apis/api.console.halo.run/v1alpha1/auth-providers';
const NOTIFICATION_API = '/apis/api.notification.halo.run/v1alpha1/userspaces';
const COMMENT_CONSOLE_API = '/apis/api.console.halo.run/v1alpha1/comments';
const REPLY_EXTENSION_API = '/apis/content.halo.run/v1alpha1/replies';
const COMMENT_PUBLIC_API = '/apis/api.halo.run/v1alpha1/comments';
const USER_PREFERENCE_API = '/apis/uc.api.halo.run/v1alpha1/user-preferences/tinye';
const PASSWORD_PATTERN = /^[A-Za-z0-9!@#$%^&*.?]+$/;
const PROFILE_TABS = ['home', 'comments', 'account', 'security', 'notifications', 'privacy'];
const TAB_ALIASES = {
  '': 'home',
  home: 'home',
  posts: 'home',
  post: 'home',
  comment: 'comments',
  comments: 'comments',
  profile: 'account',
  account: 'account',
  setting: 'account',
  settings: 'account',
  security: 'security',
  authentication: 'security',
  password: 'security',
  bindings: 'security',
  notifications: 'notifications',
  notification: 'notifications',
  messages: 'notifications',
  privacy: 'privacy',
  private: 'privacy',
  visibility: 'privacy',
};

export function initializeProfilePage({ signal, getCurrentUser, updateCurrentUser, showToast }) {
  const root = document.querySelector('[data-profile-page]');
  if (!root || signal?.aborted) return;
  const username = root.dataset.profileUsername || '';
  if (!username) return;

  void activateSelfProfile({
    root,
    username,
    signal,
    getCurrentUser,
    updateCurrentUser,
    showToast,
  });
}

function profileCommentStorageKey(username) {
  return `tinye-profile-comments:${username}`;
}

function readStoredCommentsVisibility(username) {
  try {
    const value = localStorage.getItem(profileCommentStorageKey(username));
    if (value === 'true') return true;
    if (value === 'false') return false;
  } catch {}
  return null;
}

function writeStoredCommentsVisibility(username, visible) {
  try {
    localStorage.setItem(profileCommentStorageKey(username), visible ? 'true' : 'false');
  } catch {}
}

function resolveProfileCommentsVisibility(root, username) {
  const stored = readStoredCommentsVisibility(username);
  if (stored !== null) return stored;
  return root.dataset.profileCommentsPublic !== 'false';
}

function readSnapshotComments(root) {
  const snapshot = root.querySelector('[data-profile-comment-snapshot]');
  if (!snapshot) return [];
  return [...snapshot.querySelectorAll('[data-profile-comment-item]')].map(node => ({
    name: '',
    key: '',
    type: 'comment',
    hash: node.dataset.commentHash || '',
    author: node.dataset.commentAuthor || '',
    content: stripCommentHtml(node.dataset.commentContent || ''),
    time: node.dataset.commentTime || '',
    url: node.dataset.commentUrl || '',
    commentName: '',
    subject: '',
    approved: node.dataset.commentApproved !== 'false',
    hidden: node.dataset.commentHidden === 'true',
  }));
}

function normalizeApiComment(entry) {
  const comment = entry?.comment || entry || {};
  const spec = comment.spec || {};
  const subject = entry?.subject?.spec || {};
  const raw = spec.raw || '';
  return {
    name: comment.metadata?.name || '',
    key: `comment:${comment.metadata?.name || ''}`,
    type: 'comment',
    content: stripCommentHtml(raw) || stripCommentHtml(spec.content || ''),
    time: spec.creationTime || comment.metadata?.creationTimestamp || '',
    url: entry?.permalink || '',
    commentName: '',
    subject: subject.title || subject.displayName || '',
    approved: spec.approved !== false,
    hidden: spec.hidden === true,
  };
}

function normalizeApiReply(entry) {
  const spec = entry?.spec || {};
  const name = entry?.metadata?.name || '';
  return {
    name,
    key: `reply:${name}`,
    type: 'reply',
    content: stripCommentHtml(spec.raw || '') || stripCommentHtml(spec.content || ''),
    time: spec.creationTime || entry?.metadata?.creationTimestamp || '',
    url: '',
    commentName: spec.commentName || '',
    subject: '回复评论',
    approved: spec.approved !== false,
    hidden: spec.hidden === true,
  };
}

function sortCommentItems(items) {
  return [...items].sort((a, b) => {
    const left = new Date(a.time || 0).getTime() || 0;
    const right = new Date(b.time || 0).getTime() || 0;
    return right - left;
  });
}

function commentTargetUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, location.origin);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch {}
  return '';
}

function formatCommentTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function stripCommentHtml(value) {
  if (!value) return '';
  try {
    const doc = new DOMParser().parseFromString(String(value), 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  } catch {
    return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function createCommentNode(item) {
  const article = document.createElement('article');
  article.className = 'profile-comment-item';
  if (item.name) article.dataset.commentName = item.name;

  const head = document.createElement('div');
  head.className = 'profile-comment-head';
  const subject = document.createElement(item.url ? 'a' : 'span');
  subject.className = 'profile-comment-subject';
  subject.textContent = item.subject || '评论';
  if (item.url) {
    subject.href = item.url;
    subject.setAttribute('target', '_blank');
    subject.setAttribute('rel', 'noopener noreferrer');
  }
  const time = document.createElement('time');
  time.className = 'profile-comment-time';
  if (item.time) time.dateTime = String(item.time);
  time.textContent = formatCommentTime(item.time);
  head.append(subject, time);

  const content = document.createElement('p');
  content.className = 'profile-comment-content';
  content.textContent = item.content || (item.url ? '查看原评论' : '暂无评论内容。');

  const meta = document.createElement('div');
  meta.className = 'profile-comment-meta';
  if (!item.approved) {
    const badge = document.createElement('span');
    badge.className = 'profile-comment-badge is-pending';
    badge.textContent = '待审核';
    meta.append(badge);
  }
  if (item.hidden) {
    const badge = document.createElement('span');
    badge.className = 'profile-comment-badge is-hidden';
    badge.textContent = '已隐藏';
    meta.append(badge);
  }
  if (item.url) {
    const link = document.createElement('a');
    link.className = 'profile-comment-link';
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = item.hidden ? '查看原评论' : '查看上下文';
    meta.append(link);
  }
  if (meta.childElementCount) article.append(head, content, meta);
  else article.append(head, content);
  return article;
}

async function sha256Hex(value) {
  if (!value || !globalThis.crypto?.subtle) return '';
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

function initializePublicProfile({ root, username, signal }) {
  if (signal?.aborted) return;
  const q = selector => root.querySelector(selector);
  const qa = selector => [...root.querySelectorAll(selector)];
  const commentsTab = q('[data-profile-comments-tab]');
  const commentsList = q('[data-profile-comment-list]');
  const commentsStatus = q('[data-profile-comments-status]');
  const commentsMore = q('[data-profile-comments-more]');
  const commentsDesc = q('[data-profile-comments-desc]');
  const publicVisible = resolveProfileCommentsVisibility(root, username);

  qa('[data-profile-self-only]').forEach(element => {
    element.hidden = true;
  });
  if (commentsTab) commentsTab.hidden = !publicVisible;
  if (commentsDesc) commentsDesc.textContent = '查看该用户发表的公开评论。';
  if (commentsMore) commentsMore.hidden = true;
  if (commentsStatus) commentsStatus.textContent = '';

  let commentsRendered = false;

  function renderPublicComments() {
    if (commentsRendered || !commentsList) return;
    commentsRendered = true;
    commentsList.replaceChildren();
    if (!publicVisible) return;
    const authorName = String(root.dataset.profileDisplayName || q('[data-profile-display-name]')?.textContent || '').trim();
    const items = readSnapshotComments(root).filter(item => {
      if (item.hidden) return false;
      return Boolean(item.author && authorName && item.author === authorName);
    });
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'profile-empty-state';
      empty.textContent = '还没有发表过公开评论。';
      commentsList.append(empty);
      return;
    }
    items.forEach(item => commentsList.append(createCommentNode(item)));
  }

  function setPublicTab(tab, { updateUrl = true } = {}) {
    const nextTab = tab === 'comments' && publicVisible ? 'comments' : 'home';
    qa('[data-profile-panel]').forEach(panel => {
      panel.hidden = panel.dataset.profilePanel !== nextTab;
    });
    qa('[data-profile-tab-link]').forEach(link => {
      const linkTab = link.dataset.profileTabLink || 'home';
      if (linkTab !== 'home' && linkTab !== 'comments') {
        link.hidden = true;
        return;
      }
      link.hidden = linkTab === 'comments' && !publicVisible;
      const active = linkTab === nextTab;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (updateUrl) {
      try {
        const url = new URL(location.href);
        if (nextTab === 'home') url.searchParams.delete('tab');
        else url.searchParams.set('tab', nextTab);
        history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
      } catch {}
    }
    if (nextTab === 'comments') renderPublicComments();
  }

  root.addEventListener('click', event => {
    const link = event.target.closest('[data-profile-tab-link]');
    if (!link || !root.contains(link)) return;
    const tab = link.dataset.profileTabLink || 'home';
    if (tab !== 'home' && tab !== 'comments') return;
    event.preventDefault();
    setPublicTab(tab);
  });

  const rawTab = (new URLSearchParams(location.search).get('tab') || '').toLowerCase();
  const requestedTab = TAB_ALIASES[rawTab] || 'home';
  setPublicTab(requestedTab, { updateUrl: true });
}

async function activateSelfProfile({ root, username, signal, getCurrentUser, updateCurrentUser, showToast }) {
  let detail = null;
  try {
    detail = await getCurrentUser();
  } catch {
    detail = null;
  }
  if (signal?.aborted) return;
  if ((detail?.user?.metadata?.name || '') !== username) {
    initializePublicProfile({ root, username, signal });
    return;
  }

  const q = selector => root.querySelector(selector);
  const qa = selector => [...root.querySelectorAll(selector)];
  const state = {
    activeTab: 'home',
    providersLoaded: false,
    providersLoading: false,
    providers: [],
    codeTimer: 0,
    notifications: {
      initialized: false,
      loading: false,
      requestId: 0,
      filter: 'unread',
      page: 1,
      size: 15,
      items: [],
      total: 0,
      hasNext: false,
      loadedFilter: '',
      statsLoaded: false,
      stats: { unread: 0, read: 0 },
    },
    comments: {
      initialized: false,
      loading: false,
      requestId: 0,
      commentPage: 1,
      replyPage: 1,
      size: 10,
      commentHasNext: false,
      replyHasNext: false,
      commentsTotal: 0,
      repliesTotal: 0,
      items: [],
      total: 0,
      hasNext: false,
      mode: '',
      emailHash: '',
      replyLinks: new Map(),
      fallbackReplies: null,
    },
    privacy: {
      loaded: false,
      loading: false,
      saving: false,
      showCommentsOnProfile: true,
    },
  };

  let activeModal = null;
  const pendingReadMutations = new WeakMap();

  function openModal({ title, content, footer = [], onClose, wide = false }) {
    if (activeModal) activeModal.close();
    const overlay = document.createElement('div');
    overlay.className = 'profile-modal';
    const backdrop = document.createElement('div');
    backdrop.className = 'profile-modal-backdrop';
    const dialog = document.createElement('div');
    dialog.className = `profile-modal-dialog${wide ? ' is-wide' : ''}`;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const titleId = `profile-modal-title-${Date.now()}`;
    dialog.setAttribute('aria-labelledby', titleId);

    const header = document.createElement('div');
    header.className = 'profile-modal-header';
    const heading = document.createElement('h2');
    heading.id = titleId;
    heading.textContent = title || '';
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'profile-modal-close';
    closeButton.setAttribute('aria-label', '关闭');
    closeButton.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    header.append(heading, closeButton);

    const body = document.createElement('div');
    body.className = 'profile-modal-body';
    if (content instanceof Node) body.append(content);
    else if (typeof content === 'string') body.innerHTML = content;

    const footerElement = document.createElement('div');
    footerElement.className = 'profile-modal-footer';
    footerElement.hidden = !footer.length;
    footer.forEach(item => footerElement.append(item));

    dialog.append(header, body, footerElement);
    overlay.append(backdrop, dialog);
    document.body.append(overlay);
    document.documentElement.classList.add('profile-modal-open');

    const previousFocus = document.activeElement;
    let closed = false;
    const onKeydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    function close(notify = true) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKeydown);
      overlay.classList.remove('is-open');
      document.documentElement.classList.remove('profile-modal-open');
      window.setTimeout(() => overlay.remove(), 200);
      if (activeModal?.close === close) activeModal = null;
      previousFocus?.focus?.({ preventScroll: true });
      if (notify) onClose?.();
    }
    const handle = { overlay, dialog, body, footer: footerElement, close };
    activeModal = handle;
    backdrop.addEventListener('click', () => close());
    closeButton.addEventListener('click', () => close());
    document.addEventListener('keydown', onKeydown);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      closeButton.focus({ preventScroll: true });
    });
    return handle;
  }

  function confirmDialog({ title, message, confirmText = '确定', cancelText = '取消', danger = false }) {
    return new Promise(resolve => {
      let settled = false;
      let modal = null;
      function finish(value) {
        if (settled) return;
        settled = true;
        modal?.close(false);
        resolve(value);
      }
      const text = document.createElement('p');
      text.className = 'profile-modal-text';
      text.textContent = message || '';
      const cancelButton = createButton(cancelText, 'button-ghost', () => finish(false));
      const confirmButton = createButton(confirmText, danger ? 'button-danger' : 'button-primary', () => finish(true));
      modal = openModal({
        title,
        content: text,
        footer: [cancelButton, confirmButton],
        onClose: () => finish(false),
      });
    });
  }

  if (signal) {
    signal.addEventListener(
      'abort',
      () => {
        clearInterval(state.codeTimer);
        state.codeTimer = 0;
        activeModal?.close();
      },
      { once: true }
    );
  }

  const accountForm = q('[data-profile-account-form]');
  const displayNameInput = q('[data-profile-display-name-input]');
  const bioInput = q('[data-profile-bio-input]');
  const accountMessage = q('[data-profile-account-message]');
  const accountSubmit = q('[data-profile-account-submit]');

  const avatarInput = q('[data-profile-avatar-input]');
  const avatarRemove = q('[data-profile-avatar-remove]');
  const avatarMessage = q('[data-profile-avatar-message]');

  const emailDisplay = q('[data-profile-email]');
  const emailStatus = q('[data-profile-email-status]');
  const emailDetails = q('[data-profile-email-details]');
  const emailForm = q('[data-profile-email-form]');
  const emailInput = q('[data-profile-email-input]');
  const codeInput = q('[data-profile-code-input]');
  const emailPasswordInput = q('[data-profile-email-password]');
  const emailPasswordHint = q('[data-profile-email-password-hint]');
  const sendCodeButton = q('[data-profile-send-code]');
  const emailMessage = q('[data-profile-email-message]');
  const emailSubmit = q('[data-profile-email-submit]');

  const passwordForm = q('[data-profile-password-form]');
  const passwordHint = q('[data-profile-password-hint]');
  const oldPasswordField = q('[data-profile-old-password-field]');
  const passwordMessage = q('[data-profile-password-message]');
  const passwordSubmit = q('[data-profile-password-submit]');

  const providersContainer = q('[data-profile-providers]');
  const providersRefresh = q('[data-profile-providers-refresh]');

  const notifFilterButtons = qa('[data-profile-notif-filter]');
  const notifList = q('[data-profile-notif-list]');
  const notifStatus = q('[data-profile-notif-status]');
  const notifMore = q('[data-profile-notif-more]');
  const notifRefresh = q('[data-profile-notif-refresh]');
  const notifReadAll = q('[data-profile-notif-read-all]');
  const notifCounts = {
    unread: q('[data-profile-notif-count="unread"]'),
    read: q('[data-profile-notif-count="read"]'),
  };

  const commentsTab = q('[data-profile-comments-tab]');
  const commentList = q('[data-profile-comment-list]');
  const commentStatus = q('[data-profile-comments-status]');
  const commentMore = q('[data-profile-comments-more]');
  const commentRefresh = q('[data-profile-comments-refresh]');
  const commentDesc = q('[data-profile-comments-desc]');
  const privacyToggle = q('[data-profile-privacy-comments]');
  const privacyMessage = q('[data-profile-privacy-message]');

  if (commentsTab) commentsTab.hidden = false;
  if (commentDesc) commentDesc.textContent = '查看你发表过的全部评论。';

  function setMessage(element, text = '', type = '') {
    if (!element) return;
    element.textContent = text;
    element.classList.remove('success', 'error');
    if (type) element.classList.add(type);
  }

  function createButton(label, className, onClick, type = 'button') {
    const button = document.createElement('button');
    button.type = type;
    button.className = `button ${className}`;
    button.textContent = label;
    if (onClick) button.addEventListener('click', onClick);
    return button;
  }

  async function apiRequest(url, { method = 'GET', body, signal: requestSignal = signal, headers = {} } = {}) {
    const init = {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...headers },
      signal: requestSignal,
      cache: 'no-store',
    };
    if (body !== undefined && body !== null) {
      if (body instanceof FormData) {
        init.body = body;
      } else {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
    }
    const response = await fetch(url, init);
    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    if (!response.ok) {
      const message =
        data && typeof data === 'object'
          ? data.detail || data.title || data.message || ''
          : '';
      const error = new Error(message || `请求失败（${response.status}）`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function setAvatarImage(src) {
    qa('[data-profile-avatar]').forEach(img => {
      const fallback = img.dataset.profileFallback || '';
      if (!img.dataset.profileAvatarBound) {
        img.dataset.profileAvatarBound = 'true';
        img.addEventListener('error', () => {
          if (fallback && img.getAttribute('src') !== fallback) img.src = fallback;
        });
      }
      const next = src || fallback;
      if (next && img.getAttribute('src') !== next) img.src = next;
    });
  }

  function applyUserDetail() {
    const user = detail?.user || {};
    const spec = user.spec || {};
    const displayName = String(spec.displayName || username).trim() || username;
    const bio = String(spec.bio || '').trim();
    const avatar = String(spec.avatar || '').trim();
    const email = String(spec.email || '').trim();
    const emailVerified = Boolean(spec.emailVerified);
    const passwordSet = Boolean(detail?.passwordSet);

    qa('[data-profile-display-name]').forEach(element => {
      element.textContent = displayName;
    });

    const bioElement = q('[data-profile-bio]');
    const bioEmptyElement = q('[data-profile-bio-empty]');
    if (bioElement && bioEmptyElement) {
      if (bio) {
        bioElement.textContent = bio;
        bioElement.hidden = false;
        bioEmptyElement.hidden = true;
      } else {
        bioElement.hidden = true;
        bioEmptyElement.hidden = false;
      }
    } else if (bioElement) {
      bioElement.textContent = bio;
      bioElement.hidden = !bio;
    }

    setAvatarImage(avatar);

    if (emailDisplay) emailDisplay.textContent = email || '未设置';
    if (emailStatus) {
      emailStatus.textContent = !email ? '未设置' : emailVerified ? '已验证' : '未验证';
      emailStatus.classList.toggle('is-verified', Boolean(email && emailVerified));
      emailStatus.classList.toggle('is-unverified', Boolean(email && !emailVerified));
    }
    if (emailInput && document.activeElement !== emailInput && !emailInput.dataset.touched) {
      emailInput.value = email;
    }
    if (emailPasswordInput) {
      const field = emailPasswordInput.closest('.profile-field');
      if (field) field.hidden = !passwordSet;
      emailPasswordInput.disabled = !passwordSet;
      emailPasswordInput.required = passwordSet;
    }
    if (emailPasswordHint) emailPasswordHint.hidden = passwordSet;

    if (passwordHint) {
      passwordHint.textContent = passwordSet
        ? '定期更换密码可以让账号更安全。'
        : '当前账号尚未设置登录密码，设置后可使用账号密码登录。';
    }
    if (oldPasswordField) {
      oldPasswordField.hidden = !passwordSet;
      const oldInput = oldPasswordField.querySelector('input');
      if (oldInput) {
        oldInput.disabled = !passwordSet;
        oldInput.required = passwordSet;
      }
    }

    if (displayNameInput && document.activeElement !== displayNameInput && !displayNameInput.dataset.touched) {
      displayNameInput.value = String(spec.displayName || '');
    }
    if (bioInput && document.activeElement !== bioInput && !bioInput.dataset.touched) {
      bioInput.value = String(spec.bio || '');
    }
  }

  function syncAccountForm(force = false) {
    const spec = detail?.user?.spec || {};
    if (displayNameInput && (force || !displayNameInput.dataset.touched)) {
      displayNameInput.value = String(spec.displayName || '');
    }
    if (bioInput && (force || !bioInput.dataset.touched)) {
      bioInput.value = String(spec.bio || '');
    }
    if (emailInput && (force || !emailInput.dataset.touched)) {
      emailInput.value = String(spec.email || '');
    }
  }

  function tabFromLocation() {
    const raw = (new URLSearchParams(location.search).get('tab') || '').toLowerCase();
    return TAB_ALIASES[raw] || 'home';
  }

  function setCommentsStatus(text = '', type = '') {
    if (!commentStatus) return;
    commentStatus.textContent = text;
    commentStatus.classList.toggle('is-error', type === 'error');
  }

  function updateCommentsFooter() {
    if (!commentMore) return;
    const comments = state.comments;
    commentMore.hidden = comments.mode !== 'api' || !comments.hasNext;
    commentMore.disabled = comments.loading;
  }

  function renderComments() {
    if (!commentList) return;
    commentList.replaceChildren();
    if (!state.comments.items.length) {
      const empty = document.createElement('div');
      empty.className = 'profile-empty-state';
      empty.textContent = '还没有发表过评论。';
      commentList.append(empty);
      return;
    }
    state.comments.items.forEach(item => commentList.append(createCommentNode(item)));
  }

  async function ensureCommentEmailHash() {
    if (state.comments.emailHash) return;
    const email = detail?.user?.spec?.email || '';
    if (!email) return;
    state.comments.emailHash = await sha256Hex(String(email).trim().toLowerCase());
  }

  function filterSnapshotComments(items) {
    const current = detail?.user || {};
    const displayName = String(current.spec?.displayName || '').trim();
    const hash = state.comments.emailHash;
    return items.filter(item => {
      if (hash && item.hash) return item.hash === hash;
      return Boolean(displayName && item.author === displayName);
    });
  }

  async function loadSnapshotComments() {
    const comments = state.comments;
    await ensureCommentEmailHash();
    if (signal?.aborted) return;
    const items = filterSnapshotComments(readSnapshotComments(root));
    comments.mode = 'snapshot';
    comments.items = items;
    comments.total = items.length;
    comments.hasNext = false;
    comments.loading = false;
    renderComments();
    setCommentsStatus(items.length ? '' : '暂无评论。');
    updateCommentsFooter();
  }

  async function loadAllUserReplies() {
    const comments = state.comments;
    if (Array.isArray(comments.fallbackReplies)) return comments.fallbackReplies;
    const collected = [];
    const pageSize = 100;
    let page = 1;
    let hasNext = true;
    let guard = 0;
    while (hasNext && guard < 30) {
      guard += 1;
      const params = new URLSearchParams({ page: String(page), size: String(pageSize) });
      const data = await apiRequest(`${REPLY_EXTENSION_API}?${params.toString()}`, { method: 'GET' });
      const items = Array.isArray(data?.items) ? data.items : [];
      collected.push(...items.filter(item => item?.spec?.owner?.name === username));
      hasNext = Boolean(data?.hasNext ?? items.length >= pageSize);
      page += 1;
    }
    comments.fallbackReplies = collected.sort((a, b) => {
      const left = new Date(a?.spec?.creationTime || a?.metadata?.creationTimestamp || 0).getTime() || 0;
      const right = new Date(b?.spec?.creationTime || b?.metadata?.creationTimestamp || 0).getTime() || 0;
      return right - left;
    });
    return comments.fallbackReplies;
  }

  async function fetchRepliesPage(page, size) {
    const comments = state.comments;
    if (Array.isArray(comments.fallbackReplies)) {
      const offset = (page - 1) * size;
      const items = comments.fallbackReplies.slice(offset, offset + size);
      return {
        items,
        page,
        size,
        total: comments.fallbackReplies.length,
        hasNext: offset + size < comments.fallbackReplies.length,
      };
    }
    const selectors = [
      `spec.owner==User#${username}`,
      `spec.owner==user#${username}`,
      `spec.owner==${username}`,
    ];
    let lastData = null;
    for (const selector of selectors) {
      try {
        const params = new URLSearchParams({
          page: String(page),
          size: String(size),
          fieldSelector: selector,
        });
        const data = await apiRequest(`${REPLY_EXTENSION_API}?${params.toString()}`, { method: 'GET' });
        if (!data || !Array.isArray(data.items)) continue;
        const items = data.items.filter(item => item?.spec?.owner?.name === username);
        lastData = { ...data, items };
        if (items.length > 0) return lastData;
      } catch (error) {
        if (error.name === 'AbortError') throw error;
      }
    }
    if (lastData && Number(lastData.total) > 0 && lastData.items.length > 0) return lastData;
    try {
      const all = await loadAllUserReplies();
      const offset = (page - 1) * size;
      return {
        items: all.slice(offset, offset + size),
        page,
        size,
        total: all.length,
        hasNext: offset + size < all.length,
      };
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      return null;
    }
  }

  async function resolveReplyPermalinks(items) {
    const comments = state.comments;
    const pending = [
      ...new Set(
        items
          .filter(item => item.type === 'reply' && item.commentName && !comments.replyLinks.has(item.commentName))
          .map(item => item.commentName)
      ),
    ];
    await Promise.all(
      pending.map(async commentName => {
        try {
          const response = await fetch(`${COMMENT_PUBLIC_API}/${encodeURIComponent(commentName)}`, {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal,
          });
          if (!response.ok) {
            comments.replyLinks.set(commentName, '');
            return;
          }
          const data = await response.json();
          comments.replyLinks.set(commentName, typeof data?.permalink === 'string' ? data.permalink : '');
        } catch {
          comments.replyLinks.set(commentName, '');
        }
      })
    );
    items.forEach(item => {
      if (item.type === 'reply' && item.commentName) {
        item.url = comments.replyLinks.get(item.commentName) || '';
      }
    });
  }

  async function loadComments({ append = false } = {}) {
    const comments = state.comments;
    if (!commentList || comments.loading) return;
    if (comments.mode === 'snapshot' && append) return;
    comments.loading = true;
    const requestId = ++comments.requestId;
    if (!append) {
      comments.commentPage = 1;
      comments.replyPage = 1;
      comments.commentHasNext = false;
      comments.replyHasNext = false;
      comments.commentsTotal = 0;
      comments.repliesTotal = 0;
      comments.items = [];
      comments.total = 0;
      comments.hasNext = false;
      comments.mode = '';
      comments.replyLinks.clear();
      comments.fallbackReplies = null;
      renderComments();
    }
    setCommentsStatus(append ? '正在加载更多评论…' : '正在加载评论…');
    updateCommentsFooter();
    try {
      const wantComments = !append || comments.commentHasNext;
      const wantReplies = !append || comments.replyHasNext;
      let commentsError = null;
      const commentsPromise = wantComments
        ? apiRequest(
            `${COMMENT_CONSOLE_API}?${new URLSearchParams({
              ownerName: username,
              ownerKind: 'User',
              page: String(comments.commentPage),
              size: String(comments.size),
            }).toString()}`,
            { method: 'GET' }
          ).catch(error => {
            commentsError = error;
            return null;
          })
        : Promise.resolve(null);
      const repliesPromise = wantReplies
        ? fetchRepliesPage(comments.replyPage, comments.size)
        : Promise.resolve(null);
      const [commentsData, repliesData] = await Promise.all([commentsPromise, repliesPromise]);
      if (signal?.aborted || requestId !== comments.requestId) return;
      if (wantComments && !commentsData) {
        if (!commentsError || commentsError.name === 'AbortError') return;
        if (commentsError.status === 401 || commentsError.status === 403 || commentsError.status === 404) {
          await loadSnapshotComments();
          return;
        }
        renderComments();
        setCommentsStatus(commentsError.message || '评论加载失败，请稍后重试。', 'error');
        if (!append && !comments.items.length) await loadSnapshotComments();
        return;
      }

      const collected = [];
      if (commentsData) {
        const rawItems = Array.isArray(commentsData.items) ? commentsData.items : [];
        collected.push(...rawItems.map(normalizeApiComment));
        comments.commentsTotal = Number(commentsData.total) || rawItems.length;
        const hasNext = Boolean(
          commentsData.hasNext ??
            (Number(commentsData.page || comments.commentPage) * comments.size < comments.commentsTotal)
        );
        comments.commentHasNext = hasNext;
        if (hasNext) {
          comments.commentPage = (Number(commentsData.page) || comments.commentPage) + 1;
        }
      }
      if (repliesData) {
        const rawReplies = Array.isArray(repliesData.items) ? repliesData.items : [];
        collected.push(...rawReplies.map(normalizeApiReply));
        comments.repliesTotal = Number(repliesData.total) || rawReplies.length;
        const hasNext = Boolean(
          repliesData.hasNext ??
            (Number(repliesData.page || comments.replyPage) * comments.size < comments.repliesTotal)
        );
        comments.replyHasNext = hasNext;
        if (hasNext) {
          comments.replyPage = (Number(repliesData.page) || comments.replyPage) + 1;
        }
      } else if (wantReplies) {
        comments.replyHasNext = false;
      }

      await resolveReplyPermalinks(collected);
      if (signal?.aborted || requestId !== comments.requestId) return;
      const seen = new Set(comments.items.map(item => item.key).filter(Boolean));
      const fresh = collected.filter(item => {
        if (!item.key) return true;
        if (seen.has(item.key)) return false;
        seen.add(item.key);
        return true;
      });
      comments.mode = 'api';
      comments.items = sortCommentItems(append ? comments.items.concat(fresh) : fresh);
      comments.total = comments.commentsTotal + comments.repliesTotal || comments.items.length;
      comments.hasNext = comments.commentHasNext || comments.replyHasNext;
      renderComments();
      if (comments.items.length) {
        setCommentsStatus(
          comments.hasNext
            ? `已显示 ${comments.items.length} / ${comments.total} 条评论`
            : `共 ${comments.items.length} 条评论`
        );
      } else {
        setCommentsStatus('');
      }
    } catch (error) {
      if (error.name === 'AbortError' || requestId !== comments.requestId) return;
      renderComments();
      setCommentsStatus(error.message || '评论加载失败，请稍后重试。', 'error');
      if (!append && !comments.items.length) await loadSnapshotComments();
    } finally {
      if (requestId === comments.requestId) {
        comments.loading = false;
        updateCommentsFooter();
      }
    }
  }

  function ensureCommentsLoaded() {
    if (state.comments.initialized) return;
    state.comments.initialized = true;
    void loadComments();
  }

  function applyPrivacyState(visible) {
    const show = Boolean(visible);
    state.privacy.showCommentsOnProfile = show;
    if (privacyToggle) privacyToggle.checked = show;
    root.dataset.profileCommentsPublic = show ? 'true' : 'false';
    writeStoredCommentsVisibility(username, show);
  }

  async function ensurePrivacyLoaded() {
    if (state.privacy.loaded || state.privacy.loading) return;
    state.privacy.loading = true;
    let visible = resolveProfileCommentsVisibility(root, username);
    try {
      const pref = await apiRequest(USER_PREFERENCE_API, { method: 'GET' });
      if (pref && typeof pref === 'object' && typeof pref.showCommentsOnProfile === 'boolean') {
        visible = pref.showCommentsOnProfile;
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
    } finally {
      state.privacy.loading = false;
    }
    if (signal?.aborted || state.privacy.loaded) return;
    state.privacy.loaded = true;
    applyPrivacyState(visible);
  }

  async function syncPublicCommentsAnnotation(visible) {
    const user = detail?.user;
    const spec = user?.spec || {};
    const name = user?.metadata?.name || username;
    if (!spec.email) return false;
    const annotations = {
      ...(user?.metadata?.annotations || {}),
      'tinye.comments.public': visible ? 'true' : 'false',
    };
    try {
      const updated = await apiRequest(`${USER_CONSOLE_API}/${encodeURIComponent(name)}`, {
        method: 'PUT',
        body: {
          displayName: spec.displayName || name,
          email: spec.email,
          avatar: spec.avatar || '',
          phone: spec.phone || '',
          bio: spec.bio || '',
          annotations,
        },
      });
      if (updated?.metadata) {
        detail.user = updated;
      } else if (user) {
        user.metadata = { ...(user.metadata || {}), annotations };
      }
      root.dataset.profileCommentsPublic = visible ? 'true' : 'false';
      updateCurrentUser?.(detail);
      return true;
    } catch {
      return false;
    }
  }

  function updateTabUrl(tab) {
    try {
      const url = new URL(location.href);
      if (tab === 'home') url.searchParams.delete('tab');
      else url.searchParams.set('tab', tab);
      history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {}
  }

  function setActiveTab(tab, { updateUrl = true } = {}) {
    const nextTab = PROFILE_TABS.includes(tab) ? tab : 'home';
    state.activeTab = nextTab;
    qa('[data-profile-panel]').forEach(panel => {
      panel.hidden = panel.dataset.profilePanel !== nextTab;
    });
    qa('[data-profile-tab-link]').forEach(link => {
      const active = link.dataset.profileTabLink === nextTab;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (updateUrl) updateTabUrl(nextTab);
    if (nextTab === 'comments') ensureCommentsLoaded();
    if (nextTab === 'privacy') void ensurePrivacyLoaded();
    if (nextTab === 'security') void ensureProvidersLoaded();
    if (nextTab === 'notifications') void ensureNotificationsLoaded();
  }

  function validateDisplayNameInput() {
    if (!displayNameInput) return true;
    if (!displayNameInput.value.trim()) {
      setMessage(accountMessage, '请填写显示名称。', 'error');
      displayNameInput.focus();
      return false;
    }
    return true;
  }

  if (accountForm) {
    if (displayNameInput) displayNameInput.addEventListener('input', () => { displayNameInput.dataset.touched = 'true'; });
    if (bioInput) bioInput.addEventListener('input', () => { bioInput.dataset.touched = 'true'; });
    accountForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (accountSubmit?.disabled || !validateDisplayNameInput()) return;
      const displayName = displayNameInput.value.trim();
      const bio = bioInput.value.trim();
      if (accountSubmit) accountSubmit.disabled = true;
      setMessage(accountMessage, '正在保存…');
      try {
        const updated = await apiRequest(PROFILE_API, {
          method: 'PUT',
          body: { displayName, bio },
        });
        if (signal?.aborted) return;
        if (updated?.metadata) {
          detail.user = updated;
        } else if (detail.user.spec) {
          detail.user.spec.displayName = displayName;
          detail.user.spec.bio = bio;
        }
        delete displayNameInput.dataset.touched;
        delete bioInput.dataset.touched;
        applyUserDetail();
        syncAccountForm(true);
        updateCurrentUser?.(detail);
        setMessage(accountMessage, '资料已保存。', 'success');
        showToast?.('个人资料已更新');
      } catch (error) {
        if (error.name !== 'AbortError') {
          setMessage(accountMessage, error.message || '保存失败，请稍后重试。', 'error');
        }
      } finally {
        if (accountSubmit) accountSubmit.disabled = false;
      }
    });
  }

  if (avatarInput) {
    avatarInput.addEventListener('change', async () => {
      const file = avatarInput.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setMessage(avatarMessage, '请选择图片文件。', 'error');
        avatarInput.value = '';
        return;
      }
      const formData = new FormData();
      formData.append('file', file);
      setMessage(avatarMessage, '正在上传…');
      try {
        const updated = await apiRequest(`${PROFILE_API}/avatar`, {
          method: 'POST',
          body: formData,
        });
        if (signal?.aborted) return;
        if (updated?.metadata) detail.user = updated;
        applyUserDetail();
        updateCurrentUser?.(detail);
        setMessage(avatarMessage, '头像已更新。', 'success');
        showToast?.('头像已更新');
      } catch (error) {
        if (error.name !== 'AbortError') {
          setMessage(avatarMessage, error.message || '头像上传失败。', 'error');
        }
      } finally {
        avatarInput.value = '';
      }
    });
  }

  if (avatarRemove) {
    avatarRemove.addEventListener('click', async () => {
      const confirmed = await confirmDialog({
        title: '移除头像',
        message: '移除后将使用默认头像，确定继续吗？',
        confirmText: '移除',
        danger: true,
      });
      if (!confirmed || signal?.aborted) return;
      setMessage(avatarMessage, '正在移除…');
      try {
        const updated = await apiRequest(`${PROFILE_API}/avatar`, { method: 'DELETE' });
        if (signal?.aborted) return;
        if (updated?.metadata) detail.user = updated;
        else if (detail.user.spec) detail.user.spec.avatar = null;
        applyUserDetail();
        updateCurrentUser?.(detail);
        setMessage(avatarMessage, '已移除头像。', 'success');
        showToast?.('已移除头像');
      } catch (error) {
        if (error.name !== 'AbortError') {
          setMessage(avatarMessage, error.message || '移除头像失败。', 'error');
        }
      }
    });
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function startCodeCooldown() {
    if (!sendCodeButton) return;
    let seconds = 60;
    clearInterval(state.codeTimer);
    sendCodeButton.disabled = true;
    sendCodeButton.textContent = `${seconds}s`;
    state.codeTimer = window.setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        clearInterval(state.codeTimer);
        state.codeTimer = 0;
        if (!signal?.aborted) {
          sendCodeButton.disabled = false;
          sendCodeButton.textContent = '重新发送';
        }
      } else if (!signal?.aborted) {
        sendCodeButton.textContent = `${seconds}s`;
      }
    }, 1000);
  }

  if (emailInput) {
    emailInput.addEventListener('input', () => { emailInput.dataset.touched = 'true'; });
    if (codeInput) codeInput.addEventListener('input', () => { codeInput.dataset.touched = 'true'; });
    if (emailPasswordInput) emailPasswordInput.addEventListener('input', () => { emailPasswordInput.dataset.touched = 'true'; });
  }

  if (sendCodeButton && emailInput) {
    sendCodeButton.addEventListener('click', async () => {
      if (sendCodeButton.disabled) return;
      const email = emailInput.value.trim();
      if (!isValidEmail(email)) {
        setMessage(emailMessage, '请输入有效的邮箱地址。', 'error');
        emailInput.focus();
        return;
      }
      sendCodeButton.disabled = true;
      sendCodeButton.textContent = '发送中…';
      setMessage(emailMessage, '正在发送验证码…');
      try {
        await apiRequest(`${PROFILE_API}/send-email-verification-code`, {
          method: 'POST',
          body: { email },
        });
        if (signal?.aborted) return;
        setMessage(emailMessage, '验证码已发送，请查收邮箱。', 'success');
        startCodeCooldown();
      } catch (error) {
        if (error.name === 'AbortError') return;
        sendCodeButton.disabled = false;
        sendCodeButton.textContent = '发送验证码';
        setMessage(emailMessage, error.message || '验证码发送失败，请稍后重试。', 'error');
      }
    });
  }

  if (emailForm) {
    emailForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (emailSubmit?.disabled) return;
      const email = emailInput?.value.trim() || '';
      const code = codeInput?.value.trim() || '';
      const password = emailPasswordInput?.value || '';
      const passwordSet = Boolean(detail.passwordSet);
      if (!isValidEmail(email)) {
        setMessage(emailMessage, '请输入有效的邮箱地址。', 'error');
        emailInput?.focus();
        return;
      }
      if (!code) {
        setMessage(emailMessage, '请输入邮箱收到的验证码。', 'error');
        codeInput?.focus();
        return;
      }
      if (!passwordSet) {
        setMessage(emailMessage, '请先在“账号与安全”中设置登录密码，再修改邮箱。', 'error');
        return;
      }
      if (!password) {
        setMessage(emailMessage, '请输入当前密码以验证身份。', 'error');
        emailPasswordInput?.focus();
        return;
      }
      if (emailSubmit) emailSubmit.disabled = true;
      setMessage(emailMessage, '正在验证…');
      try {
        await apiRequest(`${PROFILE_API}/verify-email`, {
          method: 'POST',
          body: { password, code },
        });
        if (signal?.aborted) return;
        if (detail.user.spec) {
          detail.user.spec.email = email;
          detail.user.spec.emailVerified = true;
        }
        if (emailForm) emailForm.reset();
        delete emailInput?.dataset.touched;
        delete codeInput?.dataset.touched;
        delete emailPasswordInput?.dataset.touched;
        applyUserDetail();
        updateCurrentUser?.(detail);
        if (emailDetails) emailDetails.open = false;
        setMessage(emailMessage, '邮箱已验证并更新。', 'success');
        showToast?.('邮箱已更新');
      } catch (error) {
        if (error.name !== 'AbortError') {
          setMessage(emailMessage, error.message || '邮箱验证失败，请检查验证码或当前密码。', 'error');
        }
      } finally {
        if (emailSubmit) emailSubmit.disabled = false;
      }
    });
  }

  if (passwordForm) {
    passwordForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (passwordSubmit?.disabled) return;
      const passwordSet = Boolean(detail.passwordSet);
      const oldPassword = passwordForm.querySelector('[name="oldPassword"]')?.value || '';
      const newPassword = passwordForm.querySelector('[name="password"]')?.value || '';
      const confirmPassword = passwordForm.querySelector('[name="confirmPassword"]')?.value || '';
      if (passwordSet && !oldPassword) {
        setMessage(passwordMessage, '请输入当前密码。', 'error');
        passwordForm.querySelector('[name="oldPassword"]')?.focus();
        return;
      }
      if (newPassword.length < 5 || newPassword.length > 257 || !PASSWORD_PATTERN.test(newPassword)) {
        setMessage(passwordMessage, '密码需为 5-257 位，仅支持字母、数字以及 !@#$%^&*.?', 'error');
        passwordForm.querySelector('[name="password"]')?.focus();
        return;
      }
      if (newPassword !== confirmPassword) {
        setMessage(passwordMessage, '两次输入的新密码不一致。', 'error');
        passwordForm.querySelector('[name="confirmPassword"]')?.focus();
        return;
      }
      if (passwordSubmit) passwordSubmit.disabled = true;
      setMessage(passwordMessage, '正在保存…');
      try {
        const body = passwordSet ? { oldPassword, password: newPassword } : { password: newPassword };
        const updated = await apiRequest(`${PROFILE_API}/password`, {
          method: 'PUT',
          body,
        });
        if (signal?.aborted) return;
        if (updated?.metadata) detail.user = updated;
        detail.passwordSet = true;
        passwordForm.reset();
        applyUserDetail();
        updateCurrentUser?.(detail);
        setMessage(passwordMessage, passwordSet ? '密码已更新。' : '登录密码已设置。', 'success');
        showToast?.(passwordSet ? '登录密码已更新' : '登录密码已设置');
      } catch (error) {
        if (error.name !== 'AbortError') {
          setMessage(passwordMessage, error.message || '密码保存失败，请检查当前密码。', 'error');
        }
      } finally {
        if (passwordSubmit) passwordSubmit.disabled = false;
      }
    });
  }

  function renderProvidersMessage(text, type = '') {
    if (!providersContainer) return;
    providersContainer.replaceChildren();
    const p = document.createElement('p');
    p.className = `profile-loading${type ? ` is-${type}` : ''}`;
    p.textContent = text;
    providersContainer.append(p);
  }

  function providerLogoUrl(provider) {
    const logo = typeof provider?.logo === 'string' ? provider.logo.trim() : '';
    if (!logo) return '';
    if (/^data:image\//i.test(logo)) return logo;
    try {
      const url = new URL(logo, location.origin);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    } catch {}
    return '';
  }

  function providerInitial(provider) {
    const name = String(provider?.displayName || provider?.name || '?').trim();
    return name.slice(0, 1).toUpperCase() || '?';
  }

  function renderProviders(providers) {
    if (!providersContainer) return;
    providersContainer.replaceChildren();
    if (!providers.length) {
      const empty = document.createElement('p');
      empty.className = 'profile-loading';
      empty.textContent = '暂无可绑定的第三方账号。';
      providersContainer.append(empty);
      return;
    }
    providers.forEach(provider => {
      const row = document.createElement('div');
      row.className = 'profile-provider';

      const logo = document.createElement('div');
      logo.className = 'profile-provider-logo';
      const logoUrl = providerLogoUrl(provider);
      if (logoUrl) {
        const img = document.createElement('img');
        img.src = logoUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', () => {
          img.remove();
          logo.textContent = providerInitial(provider);
        });
        logo.append(img);
      } else {
        logo.textContent = providerInitial(provider);
      }

      const main = document.createElement('div');
      main.className = 'profile-provider-main';
      const name = document.createElement('strong');
      name.textContent = provider.displayName || provider.name || '第三方账号';
      const desc = document.createElement('p');
      desc.textContent = provider.description || '绑定后可使用该账号快捷登录。';
      main.append(name, desc);

      const action = document.createElement('div');
      action.className = 'profile-provider-action';
      if (provider.isBound) {
        const badge = document.createElement('span');
        badge.className = 'profile-badge is-verified';
        badge.textContent = '已绑定';
        const unbindButton = createButton('解除绑定', 'button-ghost', async () => {
          if (!provider.unbindingUrl || unbindButton.disabled) return;
          const confirmed = await confirmDialog({
            title: `解除绑定 ${provider.displayName || '第三方账号'}`,
            message: '解绑后将无法使用该账号快捷登录，你仍然可以通过其他方式登录。',
            confirmText: '解除绑定',
            danger: true,
          });
          if (!confirmed || signal?.aborted) return;
          unbindButton.disabled = true;
          unbindButton.textContent = '处理中…';
          try {
            await apiRequest(provider.unbindingUrl, { method: 'PUT' });
            if (signal?.aborted) return;
            showToast?.('已解除账号绑定');
            await loadProviders(true);
          } catch (error) {
            if (error.name !== 'AbortError') {
              unbindButton.disabled = false;
              unbindButton.textContent = '解除绑定';
              showToast?.(error.message || '解除绑定失败，请稍后重试');
            }
          }
        });
        action.append(badge, unbindButton);
      } else {
        const bindButton = createButton('立即绑定', 'button-primary', () => {
          if (!provider.bindingUrl) return;
          try {
            const url = new URL(provider.bindingUrl, location.href);
            if (!/^https?:$/.test(url.protocol)) return;
            url.searchParams.set('redirect_uri', location.href);
            location.href = url.href;
          } catch {
            showToast?.('无法发起账号绑定，请稍后重试');
          }
        });
        action.append(bindButton);
      }

      row.append(logo, main, action);
      providersContainer.append(row);
    });
  }

  async function loadProviders(force = false) {
    if (!providersContainer || state.providersLoading) return;
    if (state.providersLoaded && !force) return;
    state.providersLoading = true;
    if (providersRefresh) providersRefresh.disabled = true;
    renderProvidersMessage(force ? '正在刷新账号绑定信息…' : '正在加载账号绑定信息…');
    try {
      const list = await apiRequest(AUTH_PROVIDERS_API);
      if (signal?.aborted) return;
      const usable = (Array.isArray(list) ? list : []).filter(
        provider => provider && provider.enabled && provider.supportsBinding
      );
      state.providers = usable;
      state.providersLoaded = true;
      renderProviders(usable);
    } catch (error) {
      if (error.name === 'AbortError') return;
      state.providersLoaded = false;
      renderProvidersMessage(error.message || '账号绑定信息加载失败，请点击刷新重试。', 'error');
    } finally {
      state.providersLoading = false;
      if (providersRefresh && !signal?.aborted) providersRefresh.disabled = false;
    }
  }

  function ensureProvidersLoaded() {
    if (!state.providersLoaded) void loadProviders(false);
  }

  if (providersRefresh) {
    providersRefresh.addEventListener('click', () => {
      void loadProviders(true);
    });
  }

  function notificationBaseUrl() {
    return `${NOTIFICATION_API}/${encodeURIComponent(username)}/notifications`;
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function stripHtml(value) {
    if (!value) return '';
    try {
      const doc = new DOMParser().parseFromString(String(value), 'text/html');
      return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    } catch {
      return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  function sanitizeNotificationHtml(dirty) {
    if (!dirty) return '';
    const allowedTags = new Set([
      'A', 'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'CODE', 'PRE',
      'BLOCKQUOTE', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR',
      'SPAN', 'DIV', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
    ]);
    const dangerousTags = new Set([
      'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON',
      'TEXTAREA', 'SELECT', 'META', 'LINK', 'BASE', 'SVG', 'MATH', 'TEMPLATE',
    ]);
    let doc;
    try {
      doc = new DOMParser().parseFromString(`<div>${String(dirty)}</div>`, 'text/html');
    } catch {
      return '';
    }
    const container = doc.body.firstElementChild;
    if (!container) return '';

    function clean(parent) {
      [...parent.childNodes].forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) return;
        if (child.nodeType !== Node.ELEMENT_NODE) {
          child.remove();
          return;
        }
        const tag = child.tagName.toUpperCase();
        if (dangerousTags.has(tag)) {
          child.remove();
          return;
        }
        if (!allowedTags.has(tag)) {
          clean(child);
          while (child.firstChild) parent.insertBefore(child.firstChild, child);
          child.remove();
          return;
        }
        [...child.attributes].forEach(attribute => {
          const name = attribute.name.toLowerCase();
          if (tag === 'A' && name === 'href') {
            const href = attribute.value.trim();
            const lower = href.toLowerCase();
            if (!href || lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
              child.removeAttribute(attribute.name);
            }
            return;
          }
          if (tag === 'A' && name === 'title') return;
          child.removeAttribute(attribute.name);
        });
        if (tag === 'A' && child.hasAttribute('href')) {
          child.setAttribute('target', '_blank');
          child.setAttribute('rel', 'noopener noreferrer');
        }
        clean(child);
      });
    }

    clean(container);
    return container.innerHTML;
  }

  function updateNotifCounts() {
    const stats = state.notifications.stats;
    if (notifCounts.unread) notifCounts.unread.textContent = String(Math.max(0, Number(stats.unread) || 0));
    if (notifCounts.read) notifCounts.read.textContent = String(Math.max(0, Number(stats.read) || 0));
  }

  function updateNotifFooter() {
    const notif = state.notifications;
    if (notifMore) {
      notifMore.hidden = notif.loading || !notif.hasNext;
      notifMore.disabled = notif.loading;
      notifMore.textContent = notif.loading ? '正在加载…' : '加载更多';
    }
    if (notifStatus) {
      notifStatus.textContent = notif.loading ? '正在加载消息…' : '';
    }
  }

  function renderNotifEmpty(text) {
    if (!notifList) return;
    notifList.replaceChildren();
    const empty = document.createElement('div');
    empty.className = 'profile-empty-state';
    empty.textContent = text;
    notifList.append(empty);
  }

  function renderNotifListLoading() {
    if (!notifList) return;
    notifList.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'profile-loading';
    loading.textContent = '正在加载消息…';
    notifList.append(loading);
  }

  function renderNotifListError(message) {
    if (!notifList) return;
    notifList.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'profile-empty-state';
    const text = document.createElement('p');
    text.textContent = message || '消息加载失败，请稍后重试。';
    const retry = createButton('重新加载', 'button-ghost', () => {
      void ensureNotificationsLoaded(true);
    });
    retry.style.marginTop = '12px';
    wrap.append(text, retry);
    notifList.append(wrap);
  }

  function openNotificationModal(item) {
    const wrap = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'profile-notif-detail-meta';
    const time = document.createElement('time');
    time.dateTime = item.metadata?.creationTimestamp || '';
    time.textContent = formatDateTime(item.metadata?.creationTimestamp);
    meta.append(time);

    const content = document.createElement('div');
    content.className = 'halo-content profile-notif-content';
    const html = typeof item.spec?.htmlContent === 'string' ? item.spec.htmlContent : '';
    const raw = typeof item.spec?.rawContent === 'string' ? item.spec.rawContent : '';
    if (html.trim()) {
      content.innerHTML = sanitizeNotificationHtml(html);
    } else {
      const paragraph = document.createElement('p');
      paragraph.textContent = stripHtml(raw) || '暂无消息内容。';
      content.append(paragraph);
    }
    wrap.append(meta, content);

    const deleteButton = createButton('删除', 'button-ghost is-danger', async () => {
      modal.close();
      const deleted = await deleteNotification(item);
      if (!deleted) return;
    });
    const closeButton = createButton('关闭', 'button-primary', () => modal.close());
    const modal = openModal({
      title: item.spec?.title || '消息详情',
      content: wrap,
      footer: [deleteButton, closeButton],
      wide: true,
    });

    if (item.spec?.unread) void markNotificationRead(item);
  }

  function renderNotifList() {
    if (!notifList) return;
    const notif = state.notifications;
    if (!notif.items.length) {
      renderNotifEmpty(notif.filter === 'unread' ? '暂无未读消息。' : '暂无已读消息。');
      return;
    }
    notifList.replaceChildren();
    notif.items.forEach(item => {
      const article = document.createElement('article');
      article.className = `profile-notif-item${item.spec?.unread ? ' is-unread' : ''}`;
      article.dataset.notifName = item.metadata?.name || '';

      const mainButton = document.createElement('button');
      mainButton.type = 'button';
      mainButton.className = 'profile-notif-main';
      mainButton.addEventListener('click', () => openNotificationModal(item));

      const dot = document.createElement('span');
      dot.className = 'profile-notif-dot';
      dot.setAttribute('aria-hidden', 'true');

      const copy = document.createElement('span');
      copy.className = 'profile-notif-copy';
      const titleRow = document.createElement('span');
      titleRow.className = 'profile-notif-title-row';
      const title = document.createElement('strong');
      title.className = 'profile-notif-title';
      title.textContent = item.spec?.title || '通知';
      const time = document.createElement('time');
      time.className = 'profile-notif-time';
      time.dateTime = item.metadata?.creationTimestamp || '';
      time.textContent = formatDateTime(item.metadata?.creationTimestamp);
      titleRow.append(title, time);
      const preview = document.createElement('span');
      preview.className = 'profile-notif-preview';
      preview.textContent = stripHtml(item.spec?.htmlContent || item.spec?.rawContent || '') || '点击查看消息详情';
      copy.append(titleRow, preview);

      mainButton.append(dot, copy);

      const actions = document.createElement('div');
      actions.className = 'profile-notif-actions-inline';
      if (item.spec?.unread) {
        const readButton = createButton('标为已读', 'button-ghost profile-notif-small-button', event => {
          event.stopPropagation();
          void markNotificationRead(item);
        });
        actions.append(readButton);
      }
      const deleteButton = createButton('删除', 'button-ghost profile-notif-small-button is-danger', event => {
        event.stopPropagation();
        void deleteNotification(item);
      });
      actions.append(deleteButton);

      article.append(mainButton, actions);
      notifList.append(article);
    });
  }

  async function loadNotifStats() {
    const notif = state.notifications;
    try {
      const stats = await apiRequest(`${notificationBaseUrl()}/-/stats`);
      if (signal?.aborted) return;
      notif.stats.unread = Number(stats?.unread ?? stats?.unreadCount ?? notif.stats.unread ?? 0) || 0;
      notif.stats.read = Number(stats?.read ?? stats?.readCount ?? notif.stats.read ?? 0) || 0;
      notif.statsLoaded = true;
      updateNotifCounts();
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  async function loadNotifList({ append = false } = {}) {
    const notif = state.notifications;
    if (append && notif.loading) return;
    if (append && !notif.hasNext) return;
    const filter = notif.filter;
    const nextPage = append ? notif.page + 1 : 1;
    const requestId = ++notif.requestId;
    notif.loading = true;
    updateNotifFooter();
    if (!append && !notif.items.length) renderNotifListLoading();
    try {
      const params = new URLSearchParams();
      params.set('page', String(nextPage));
      params.set('size', String(notif.size));
      params.set('fieldSelector', `spec.unread=${filter === 'unread' ? 'true' : 'false'}`);
      const data = await apiRequest(`${notificationBaseUrl()}?${params.toString()}`);
      if (signal?.aborted || notif.filter !== filter || requestId !== notif.requestId) return;
      const items = Array.isArray(data?.items) ? data.items : [];
      notif.items = append ? [...notif.items, ...items] : items;
      notif.page = Number(data?.page ?? nextPage) || nextPage;
      notif.total = Number(data?.total ?? notif.items.length) || notif.items.length;
      notif.hasNext = Boolean(data?.hasNext ?? notif.items.length < notif.total);
      notif.loadedFilter = filter;
      renderNotifList();
    } catch (error) {
      if (error.name === 'AbortError' || notif.filter !== filter || requestId !== notif.requestId) return;
      if (append) {
        showToast?.('加载更多消息失败，请稍后重试');
      } else {
        notif.items = [];
        notif.hasNext = false;
        renderNotifListError(error.message);
      }
    } finally {
      if (requestId === notif.requestId) {
        notif.loading = false;
        if (!signal?.aborted && notif.filter === filter) updateNotifFooter();
      }
    }
  }

  async function ensureNotificationsLoaded(force = false) {
    const notif = state.notifications;
    if (notif.initialized && !force) return;
    if (notif.loading) return;
    notif.initialized = true;
    if (force) notif.loadedFilter = '';
    renderNotifListLoading();
    await Promise.all([loadNotifStats(), loadNotifList()]);
  }

  async function markNotificationRead(item) {
    if (!item?.spec?.unread || !item.metadata?.name) return;
    if (pendingReadMutations.has(item)) return pendingReadMutations.get(item);
    const task = (async () => {
      try {
        const updated = await apiRequest(
          `${notificationBaseUrl()}/${encodeURIComponent(item.metadata.name)}/mark-as-read`,
          { method: 'PUT' }
        );
        if (signal?.aborted) return;
        item.spec.unread = false;
        if (updated?.spec) item.spec = updated.spec;
        const notif = state.notifications;
        notif.stats.unread = Math.max(0, (Number(notif.stats.unread) || 0) - 1);
        notif.stats.read = (Number(notif.stats.read) || 0) + 1;
        updateNotifCounts();
        if (notif.filter === 'unread') {
          notif.items = notif.items.filter(entry => entry.metadata?.name !== item.metadata.name);
          notif.total = Math.max(0, notif.total - 1);
        }
        renderNotifList();
      } catch (error) {
        if (error.name !== 'AbortError') showToast?.('标记已读失败，请稍后重试');
      }
    })().finally(() => pendingReadMutations.delete(item));
    pendingReadMutations.set(item, task);
    return task;
  }

  async function deleteNotification(item) {
    if (!item?.metadata?.name) return false;
    if (pendingReadMutations.has(item)) {
      try {
        await pendingReadMutations.get(item);
      } catch {}
      if (signal?.aborted) return false;
    }
    const confirmed = await confirmDialog({
      title: '删除消息',
      message: '删除后无法恢复，确定删除这条消息吗？',
      confirmText: '删除',
      danger: true,
    });
    if (!confirmed || signal?.aborted) return false;
    try {
      await apiRequest(`${notificationBaseUrl()}/${encodeURIComponent(item.metadata.name)}`, {
        method: 'DELETE',
      });
      if (signal?.aborted) return false;
      const wasUnread = Boolean(item.spec?.unread);
      const notif = state.notifications;
      notif.items = notif.items.filter(entry => entry.metadata?.name !== item.metadata.name);
      notif.total = Math.max(0, notif.total - 1);
      if (wasUnread) notif.stats.unread = Math.max(0, (Number(notif.stats.unread) || 0) - 1);
      else notif.stats.read = Math.max(0, (Number(notif.stats.read) || 0) - 1);
      updateNotifCounts();
      renderNotifList();
      showToast?.('消息已删除');
      return true;
    } catch (error) {
      if (error.name !== 'AbortError') showToast?.(error.message || '删除消息失败，请稍后重试');
      return false;
    }
  }

  function setNotifFilter(filter) {
    const notif = state.notifications;
    if (notif.filter === filter) return;
    notif.filter = filter === 'read' ? 'read' : 'unread';
    notif.items = [];
    notif.page = 1;
    notif.total = 0;
    notif.hasNext = false;
    notif.loadedFilter = '';
    notifFilterButtons.forEach(button => {
      const active = button.dataset.profileNotifFilter === notif.filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderNotifListLoading();
    void loadNotifList();
  }

  if (notifFilterButtons.length) {
    notifFilterButtons.forEach(button => {
      button.addEventListener('click', () => setNotifFilter(button.dataset.profileNotifFilter || 'unread'));
    });
  }
  if (notifMore) {
    notifMore.addEventListener('click', () => {
      void loadNotifList({ append: true });
    });
  }
  if (notifRefresh) {
    notifRefresh.addEventListener('click', () => {
      const notif = state.notifications;
      notif.items = [];
      notif.page = 1;
      notif.hasNext = false;
      notif.loadedFilter = '';
      void Promise.all([loadNotifStats(), loadNotifList()]);
    });
  }
  if (notifReadAll) {
    notifReadAll.addEventListener('click', async () => {
      if (notifReadAll.disabled) return;
      notifReadAll.disabled = true;
      const previousText = notifReadAll.textContent;
      notifReadAll.textContent = '处理中…';
      try {
        await apiRequest(`${notificationBaseUrl()}/-/mark-all-as-read`, { method: 'PUT' });
        if (signal?.aborted) return;
        const notif = state.notifications;
        notif.stats.read = (Number(notif.stats.read) || 0) + (Number(notif.stats.unread) || 0);
        notif.stats.unread = 0;
        updateNotifCounts();
        showToast?.('已全部标为已读');
        notif.items = [];
        notif.page = 1;
        notif.hasNext = false;
        await Promise.all([loadNotifStats(), loadNotifList()]);
      } catch (error) {
        if (error.name !== 'AbortError') showToast?.(error.message || '操作失败，请稍后重试');
      } finally {
        if (!signal?.aborted) {
          notifReadAll.disabled = false;
          notifReadAll.textContent = previousText || '全部已读';
        }
      }
    });
  }

  if (commentMore) {
    commentMore.addEventListener('click', () => {
      if (!state.comments.loading) void loadComments({ append: true });
    });
  }
  if (commentRefresh) {
    commentRefresh.addEventListener('click', () => {
      if (!state.comments.loading) void loadComments();
    });
  }
  if (privacyToggle) {
    privacyToggle.addEventListener('change', async () => {
      if (state.privacy.saving) return;
      const visible = privacyToggle.checked;
      state.privacy.saving = true;
      privacyToggle.disabled = true;
      applyPrivacyState(visible);
      setMessage(privacyMessage, '正在保存…');
      try {
        await apiRequest(USER_PREFERENCE_API, {
          method: 'PUT',
          body: { showCommentsOnProfile: visible },
        });
        const synced = await syncPublicCommentsAnnotation(visible);
        if (signal?.aborted) return;
        if (synced) setMessage(privacyMessage, '隐私设置已保存。', 'success');
        else setMessage(privacyMessage, '已保存到个人中心，当前账号无法同步公开主页展示状态。');
      } catch (error) {
        if (error.name === 'AbortError') return;
        applyPrivacyState(!visible);
        setMessage(privacyMessage, error.message || '隐私设置保存失败，请稍后重试。', 'error');
      } finally {
        state.privacy.saving = false;
        privacyToggle.disabled = false;
      }
    });
  }

  // Bind tab switching after all elements are wired.
  root.addEventListener('click', event => {
    const link = event.target.closest('[data-profile-tab-link]');
    if (!link || !root.contains(link)) return;
    const tab = link.dataset.profileTabLink || 'home';
    if (!PROFILE_TABS.includes(tab)) return;
    event.preventDefault();
    if (state.activeTab === tab) {
      updateTabUrl(tab);
      return;
    }
    setActiveTab(tab);
  });

  root.querySelectorAll('[data-profile-self-only]').forEach(element => {
    element.hidden = false;
  });
  root.dataset.profileSelf = 'true';
  applyUserDetail();
  syncAccountForm(true);
  updateNotifCounts();
  updateNotifFooter();
  setActiveTab(tabFromLocation(), { updateUrl: true });
  void ensurePrivacyLoaded();
}