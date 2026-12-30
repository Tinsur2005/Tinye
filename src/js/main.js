import Swup from 'swup';
import SwupHeadPlugin from '@swup/head-plugin';
import lazyFishRowUrl from '../assets/lazy-fish-row.svg?url&no-inline';
import lazyFishRowStaticUrl from '../assets/lazy-fish-row-static.svg?url&no-inline';
import { initializeProfilePage } from './profile.js';
import '../css/main.css';
import '../css/profile.css';

const root = document.documentElement;
const body = document.body;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const supportsViewTransition = 'startViewTransition' in document;
let swup = null;
let refreshNavMorph = null;
let lockNavMorphForNavigation = null;
let isNavMorphNavigationLocked = null;
let finishNavMorphAfterNavigation = null;
let lockNavMorphForSharedTitle = null;
let settleNavMorphAfterSharedTitle = null;
let getNavMorphLandingTop = null;
let navTransitionLayer = null;
let pageAbort = null;
let sharedTitle = null;
let sharedTitleLink = null;
let sharedTitleOriginalStyle = null;
let sharedTitleTimer = 0;
let articleLandingActive = false;
let articleRevealTimer = 0;
let toastTimer = 0;
let pageScrollLocked = false;
let sharedTitleFallbackPromise = null;
const SCROLL_LOCK_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);
const heightAnimations = new WeakMap();
const pageLoads = new WeakMap();
const PAGE_LOADER_DELAY = 180;
const PAGE_LOADER_MIN_VISIBLE = 260;
let loaderVisit = null;
let loaderUsesNativeTransition = false;
let lazyImageObserver = null;
let commentEnhancementCleanup = null;
let userModuleRequest = null;
let currentUserDetail = null;
let loginModal = null;
let loginModalTrigger = null;
let loginModalCloseTimer = null;
let logoutConfirmModal = null;
let logoutConfirmTrigger = null;
let logoutConfirmCloseTimer = null;
let logoutInProgress = false;
const LAZY_ROOT_MARGIN = 320;
const LAZY_MIN_EDGE = 44;

function animateHeight(element, fromHeight, toHeight, options = {}) {
  if (!element || reducedMotion.matches) return null;
  const previous = heightAnimations.get(element);
  if (previous) previous.cancel();
  const delta = Math.abs(toHeight - fromHeight);
  if (delta < 1) {
    heightAnimations.delete(element);
    element.classList.remove('is-resizing');
    return null;
  }
  element.classList.add('is-resizing');
  const duration = options.duration ?? Math.round(400 + Math.min(260, delta * .3));
  const animation = element.animate(
    [{ height: `${fromHeight}px` }, { height: `${toHeight}px` }],
    { duration, delay: options.delay ?? 0, easing: options.easing ?? 'cubic-bezier(.22, 1, .36, 1)' }
  );
  heightAnimations.set(element, animation);
  animation.finished.catch(() => {}).finally(() => {
    if (heightAnimations.get(element) !== animation) return;
    heightAnimations.delete(element);
    element.classList.remove('is-resizing');
  });
  return animation;
}

function animateContentIn(elements, options = {}) {
  if (reducedMotion.matches) return;
  const { y = 10, duration = 380, stagger = 34, maxDelay = 180 } = options;
  [...elements].forEach((element, index) => {
    if (!element) return;
    element.animate(
      [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }],
      { duration, delay: Math.min(index * stagger, maxDelay), easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' }
    );
  });
}

function createLinkCrossfade(container, groups, fromHeight) {
  if (!groups || reducedMotion.matches) return;
  const rect = groups.getBoundingClientRect();
  const wrapper = document.createElement('div');
  wrapper.className = `links-body link-crossfade${container.classList.contains('is-filtered') ? ' is-filtered' : ''}`;
  wrapper.setAttribute('aria-hidden', 'true');
  Object.assign(wrapper.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${fromHeight}px`, padding: '0', margin: '0', overflow: 'hidden', pointerEvents: 'none', zIndex: '70' });
  const ghost = groups.cloneNode(true);
  ghost.removeAttribute('data-link-groups');
  ghost.querySelectorAll('[data-link-group-filter]').forEach(node => node.removeAttribute('data-link-group-filter'));
  wrapper.append(ghost);
  document.body.append(wrapper);
  const animation = wrapper.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
  animation.finished.catch(() => {}).finally(() => wrapper.remove());
}

function createElementCrossfade(element) {
  if (!element || reducedMotion.matches) return;
  const rect = element.getBoundingClientRect();
  const wrapper = document.createElement('div');
  wrapper.className = 'list-crossfade';
  wrapper.setAttribute('aria-hidden', 'true');
  Object.assign(wrapper.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0', padding: '0', overflow: 'hidden', pointerEvents: 'none', zIndex: '70' });
  const ghost = element.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.removeAttribute('data-post-list');
  ghost.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  wrapper.append(ghost);
  document.body.append(wrapper);
  const animation = wrapper.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
  animation.finished.catch(() => {}).finally(() => wrapper.remove());
}

function postListShell(list) {
  return list?.closest('[data-post-list-wrap]') || list;
}

function postSearchMatches(post, query) {
  if (!query) return true;
  return `${post.dataset.search || ''} ${post.textContent}`.toLocaleLowerCase().includes(query);
}

function refreshPostList(list, mutate, options = {}) {
  if (!list) return;
  const shell = postListShell(list);
  const beforeHeight = shell.getBoundingClientRect().height;
  if (options.ghost !== false) createElementCrossfade(list);
  mutate();
  const posts = [...list.children].filter(node => node.classList.contains('post'));
  const visible = posts.filter(post => !post.hidden);
  const empty = shell.querySelector('[data-post-empty]');
  const showEmpty = Boolean(empty) && options.showEmpty && posts.length > 0 && visible.length === 0;
  if (empty && options.showEmpty) empty.hidden = !showEmpty;
  const afterHeight = shell.getBoundingClientRect().height;
  animateHeight(shell, beforeHeight, afterHeight, { duration: options.duration ?? 460 });
  const targets = options.animating || (options.ghost !== false ? visible : []);
  animateContentIn(targets, { y: options.y ?? 10, duration: 360, stagger: 34, maxDelay: 160 });
  if (showEmpty) animateContentIn([empty], { y: 8, duration: 300 });
}

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  if (!toast || !message) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast is-visible ${type}`;
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 3200);
}

function sameOrigin(url) {
  try { return new URL(url, location.href).origin === location.origin; } catch { return false; }
}

function updateThemeButtons() {
  const dark = root.dataset.theme === 'dark';
  const sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/>';
  const moon = '<path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z"/>';
  document.querySelectorAll('.theme-toggle,.morph-theme').forEach(button => {
    button.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
    let icon = button.querySelector('svg');
    if (!icon) {
      icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('class', 'icon'); icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('fill', 'none'); icon.setAttribute('stroke', 'currentColor'); icon.setAttribute('stroke-width', '1.7'); icon.setAttribute('aria-hidden', 'true');
      button.append(icon);
    }
    icon.innerHTML = dark ? sun : moon;
  });
  document.querySelectorAll('.brand-logo[data-light]').forEach(image => {
    const next = dark && image.dataset.dark ? image.dataset.dark : image.dataset.light;
    if (next && image.getAttribute('src') !== next) image.src = next;
  });
}

function toggleTheme() {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.colorScheme = root.dataset.theme;
  root.classList.remove('color-scheme-auto', 'color-scheme-light', 'color-scheme-dark');
  root.classList.add(`color-scheme-${root.dataset.theme}`);
  try { localStorage.setItem('tinye-theme', root.dataset.theme); } catch {}
  updateThemeButtons();
}

let navIndicatorReady = false;
let navIndicatorPending = false;

function refreshNavIndicator(animate = navIndicatorReady) {
  const groups = [...document.querySelectorAll('.site-header .navbar .nav-links')];
  const previousIndicator = document.querySelector('.site-header .navbar .nav-indicator.is-visible');
  const previousGroup = previousIndicator?.closest('.nav-links') || null;
  let previousRect = null;
  if (previousIndicator) {
    const rect = previousIndicator.getBoundingClientRect();
    if (rect.width > 0) previousRect = { left: rect.left, width: rect.width };
  }
  groups.forEach(group => {
    let indicator = [...group.children].find(child => child.classList?.contains('nav-indicator'));
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.className = 'nav-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      group.append(indicator);
    }
    let activeLink = null;
    for (const child of group.children) {
      if (child === indicator) continue;
      if (child.matches('a[aria-current="page"]')) { activeLink = child; break; }
      if (!child.classList.contains('nav-item')) continue;
      const direct = child.querySelector(':scope > .nav-link[aria-current="page"]');
      if (direct) { activeLink = direct; break; }
      if (child.querySelector('.nav-dropdown a[aria-current="page"]')) {
        activeLink = child.querySelector(':scope > .nav-link');
        break;
      }
    }
    if (!activeLink || activeLink.hidden || group.offsetParent === null) {
      if (indicator.classList.contains('is-visible')) {
        indicator.classList.add('is-instant');
        indicator.classList.remove('is-visible');
        void indicator.offsetWidth;
        indicator.classList.remove('is-instant');
      }
      return;
    }
    const groupRect = group.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    const left = linkRect.left - groupRect.left;
    if (animate && previousRect && previousGroup && previousGroup !== group) {
      const startLeft = previousRect.left - groupRect.left;
      indicator.classList.add('is-visible', 'is-instant');
      indicator.style.width = `${previousRect.width}px`;
      indicator.style.transform = `translate3d(${startLeft}px,0,0)`;
      void indicator.offsetWidth;
      indicator.classList.remove('is-instant');
      indicator.style.width = `${linkRect.width}px`;
      indicator.style.transform = `translate3d(${left}px,0,0)`;
      return;
    }
    if (!animate) indicator.classList.add('is-instant');
    indicator.style.width = `${linkRect.width}px`;
    indicator.style.transform = `translate3d(${left}px,0,0)`;
    indicator.classList.add('is-visible');
    if (!animate) {
      void indicator.offsetWidth;
      indicator.classList.remove('is-instant');
    }
  });
  navIndicatorReady = true;
}

function syncActiveNavigation() {
  const current = location.pathname.replace(/\/$/, '') || '/';
  document.querySelectorAll('.navbar a[href],.morph-links a[href],.mobile-drawer-nav a[href]').forEach(link => {
    if (link.closest('.nav-user')) {
      link.removeAttribute('aria-current');
      return;
    }
    if (!sameOrigin(link.href)) return;
    const path = new URL(link.href).pathname.replace(/\/$/, '') || '/';
    if (link.getAttribute('aria-current') === 'page' && path !== current) link.removeAttribute('aria-current');
    if (path === current) link.setAttribute('aria-current', 'page');
  });
}

function hideUnavailablePluginLinks() {
  const checks = [
    { enabled: body.dataset.linksPlugin === 'true', matches: path => path === '/links' || path.startsWith('/links/') },
    { enabled: body.dataset.portfolioPlugin === 'true', matches: path => path === '/portfolio' || path.startsWith('/portfolio/') },
  ];
  document.querySelectorAll('.navbar a[href],.mobile-drawer-nav a[href],.morph-links a[href],.footer a[href]').forEach(link => {
    if (!sameOrigin(link.href)) return;
    const path = new URL(link.href).pathname;
    const unavailable = checks.some(check => !check.enabled && check.matches(path));
    link.hidden = unavailable;
  });
}

function closeMobileUserMenu() {
  document.querySelectorAll('.mobile-user-more-wrap.is-open').forEach(wrap => {
    wrap.classList.remove('is-open');
    wrap.querySelector('[data-user-menu-toggle]')?.setAttribute('aria-expanded', 'false');
  });
}

function setMobileDrawer(open) {
  const menu = document.getElementById('mobile-menu');
  if (!menu) return;
  closeMobileUserMenu();
  menu.classList.toggle('is-open', open);
  menu.setAttribute('aria-hidden', String(!open));
  menu.inert = !open;
  root.classList.toggle('mobile-drawer-open', open);
  document.querySelectorAll('.menu-toggle').forEach(button => {
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
  });
  if (open) closeNavSubmenus();
}

function closeNavSubmenus(except) {
  document.querySelectorAll('.nav-item.has-submenu.is-open').forEach(item => {
    if (item === except) return;
    item.classList.remove('is-open');
    item.querySelector('.nav-submenu-toggle')?.setAttribute('aria-expanded', 'false');
  });
}

function initializeHeader() {
  document.addEventListener('click', event => {
    const accountMenuToggle = event.target.closest('[data-user-menu-toggle]');
    if (accountMenuToggle) {
      event.preventDefault();
      const wrap = accountMenuToggle.closest('.mobile-user-more-wrap');
      const open = !wrap?.classList.contains('is-open');
      closeMobileUserMenu();
      if (open && wrap) {
        wrap.classList.add('is-open');
        accountMenuToggle.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    if (!event.target.closest('.mobile-user-more-wrap')) closeMobileUserMenu();
    const submenuToggle = event.target.closest('.nav-submenu-toggle');
    if (submenuToggle) {
      event.preventDefault();
      const item = submenuToggle.closest('.nav-item.has-submenu');
      if (!item) return;
      const open = !item.classList.contains('is-open');
      closeNavSubmenus(item);
      item.classList.toggle('is-open', open);
      submenuToggle.setAttribute('aria-expanded', String(open));
      return;
    }
    if (event.target.closest('.nav-dropdown-link') || !event.target.closest('.nav-item.has-submenu')) closeNavSubmenus();
    const themeButton = event.target.closest('.theme-toggle,.morph-theme');
    if (themeButton) { event.preventDefault(); toggleTheme(); return; }
    if (event.target.closest('[data-mobile-drawer-close]')) {
      setMobileDrawer(false);
      return;
    }
    const menuButton = event.target.closest('.menu-toggle');
    if (menuButton) {
      const menu = document.getElementById('mobile-menu');
      if (!menu) return;
      setMobileDrawer(!menu.classList.contains('is-open'));
      return;
    }
    if (event.target.closest('.mobile-menu a')) {
      setMobileDrawer(false);
    }
    const searchButton = event.target.closest('.search-toggle');
    const mobileSearch = event.target.closest('.mobile-search-link');
    if (searchButton || mobileSearch) {
      event.preventDefault();
      setMobileDrawer(false);
      openSearchWidget();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      setMobileDrawer(false);
      closeMobileUserMenu();
      closeNavSubmenus();
    }
  });
  document.getElementById('back-to-top')?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' }));
  window.addEventListener('scroll', () => document.getElementById('back-to-top')?.classList.toggle('is-visible', scrollY > 700), { passive: true });
  updateThemeButtons();
}

function initializeNavMorph() {
  const navbar = document.querySelector('.navbar');
  if (!navbar || reducedMotion.matches) return;
  const brand = navbar.querySelector('.brand');
  const sources = [...navbar.querySelectorAll('.nav-links:not(.nav-links-right) > .nav-item,.nav-links-right > .nav-item,.nav-links:not(.nav-links-right) > a,.nav-links-right > a')];
  if (!brand || !sources.length) return;
  const outer = document.createElement('div');
  outer.className = 'navbar-morph';
  outer.setAttribute('aria-hidden', 'true');
  outer.inert = true;
  const surface = document.createElement('div'); surface.className = 'morph-surface'; outer.append(surface);
  const originalLayer = document.createElement('div'); originalLayer.className = 'morph-original-layer';
  const originalClone = navbar.cloneNode(true); originalClone.classList.add('morph-original');
  originalClone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  originalClone.setAttribute('aria-hidden', 'true'); originalClone.inert = true; originalLayer.append(originalClone); outer.append(originalLayer);
  const capsule = document.createElement('div'); capsule.className = 'morph-capsule'; capsule.setAttribute('aria-hidden', 'true'); capsule.inert = true;
  const cloneNavNode = node => {
    const clone = node.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(item => item.removeAttribute('id'));
    clone.querySelectorAll('.nav-item.is-open').forEach(item => item.classList.remove('is-open'));
    clone.querySelectorAll('.nav-submenu-toggle').forEach(button => button.setAttribute('aria-expanded', 'false'));
    return clone;
  };
  const leftLinks = document.createElement('div'); leftLinks.className = 'morph-links morph-links-left';
  [...(navbar.querySelector('.nav-links:not(.nav-links-right)')?.children || [])].forEach(child => {
    if (child.tagName !== 'A' && !child.classList.contains('nav-item')) return;
    leftLinks.append(cloneNavNode(child));
  });
  capsule.append(leftLinks);
  const sideRight = document.createElement('div'); sideRight.className = 'morph-side-right';
  const rightLinks = document.createElement('div'); rightLinks.className = 'morph-links morph-links-right';
  [...(navbar.querySelector('.nav-links-right')?.children || [])].forEach(child => {
    if (child.tagName !== 'A' && !child.classList.contains('nav-item')) return;
    rightLinks.append(cloneNavNode(child));
  });
  sideRight.append(rightLinks);
  const actions = document.createElement('div'); actions.className = 'morph-actions';
  navbar.querySelectorAll('.nav-actions .search-toggle,.nav-actions .theme-toggle,.nav-actions .nav-user,.nav-actions .menu-toggle').forEach(button => {
    const clone = button.cloneNode(true); clone.removeAttribute('id'); actions.append(clone);
  });
  sideRight.append(actions); capsule.append(sideRight);
  outer.append(capsule); body.append(outer);
  let baseTop = 0, baseWidth = 0, baseHeight = 0, targetWidth = 0, targetHeight = 0, ticking = false, locked = false, navigationLocked = false, lastRaw = 0;
  const start = 36, end = 150;
  function measure() { const rect = navbar.getBoundingClientRect(); baseTop = rect.top + scrollY; baseWidth = rect.width; baseHeight = rect.height; targetWidth = capsule.offsetWidth; targetHeight = capsule.offsetHeight; }
  function applyMorphState(raw) {
    lastRaw = raw;
    const eased = raw * raw * (3 - 2 * raw);
    const width = baseWidth + (targetWidth - baseWidth) * eased;
    const height = baseHeight + (targetHeight - baseHeight) * eased;
    const top = (baseTop - start) + ((innerWidth <= 600 ? 10 : 14) - (baseTop - start)) * eased;
    const viewportWidth = document.documentElement.clientWidth;
    const desktopLeft = (viewportWidth - width) / 2;
    const mobileLeft = Math.max(12, viewportWidth - width - 12);
    const left = innerWidth <= 600 ? desktopLeft + (mobileLeft - desktopLeft) * eased : desktopLeft;
    Object.assign(outer.style, { width: `${width}px`, height: `${height}px`, top: `${top}px`, left: `${left}px`, borderRadius: `${eased * height / 2}px` });
    surface.style.opacity = String(Math.min(1, raw * 3));
    originalLayer.style.opacity = String(Math.max(0, 1 - raw * 3));
    originalLayer.style.transform = `scale(${1 - eased * .035})`;
    originalLayer.inert = raw >= .22;
    capsule.style.opacity = String(Math.min(1, Math.max(0, (raw - .18) / .4)));
    capsule.style.transform = `translate(-50%,-50%) translateY(${(1 - eased) * 6}px)`;
    capsule.inert = raw <= .4; capsule.setAttribute('aria-hidden', String(raw <= .4));
  }
  function update() {
    ticking = false;
    if (locked) return;
    const y = scrollY;
    if (y <= start) {
      lastRaw = 0;
      if (outer.classList.contains('is-active')) closeNavSubmenus();
      outer.classList.remove('is-active', 'is-glass'); outer.setAttribute('aria-hidden', 'true'); outer.inert = true;
      navbar.style.visibility = ''; navbar.removeAttribute('aria-hidden'); navbar.inert = false; return;
    }
    if (!outer.classList.contains('is-active')) closeNavSubmenus();
    outer.classList.add('is-active'); outer.setAttribute('aria-hidden', 'false'); outer.inert = false;
    navbar.style.visibility = 'hidden'; navbar.setAttribute('aria-hidden', 'true'); navbar.inert = true;
    applyMorphState(Math.min(1, Math.max(0, (y - start) / (end - start))));
  }
  const request = () => { if (!ticking && !locked) { ticking = true; requestAnimationFrame(update); } };
  refreshNavMorph = () => { locked = false; navigationLocked = false; outer.classList.remove('is-glass'); measure(); update(); };

  function animateOuterToExpanded(duration) {
    return new Promise(resolve => {
      measure();
      const fromRaw = lastRaw;
      const fromTop = parseFloat(outer.style.top) || outer.getBoundingClientRect().top;
      const toTop = Math.max(0, baseTop);
      const startedAt = performance.now();
      let settled = false;
      let frame = 0;
      const finish = completed => {
        if (settled) return;
        settled = true;
        if (frame) cancelAnimationFrame(frame);
        resolve(completed);
      };
      const tick = now => {
        if (settled) return;
        const t = duration > 0 ? Math.min(1, (now - startedAt) / duration) : 1;
        const eased = 1 - Math.pow(1 - t, 3);
        applyMorphState(fromRaw * (1 - eased));
        outer.style.top = `${fromTop + (toTop - fromTop) * eased}px`;
        if (t < 1) { frame = requestAnimationFrame(tick); return; }
        finish(true);
      };
      if (duration > 0) frame = requestAnimationFrame(tick);
      else tick(startedAt + 1);
    });
  }

  function finishExpandedVisual() {
    outer.classList.remove('is-active', 'is-glass'); outer.setAttribute('aria-hidden', 'true'); outer.inert = true;
    navbar.style.visibility = ''; navbar.removeAttribute('aria-hidden'); navbar.inert = false;
    locked = false; lastRaw = 0;
  }

  function pinExpandedOverlay(rect) {
    lastRaw = 0;
    outer.classList.add('is-active', 'is-glass'); outer.setAttribute('aria-hidden', 'false'); outer.inert = false;
    Object.assign(outer.style, { width: `${rect.width}px`, height: `${rect.height}px`, top: `${rect.top}px`, left: `${rect.left}px`, borderRadius: '0px' });
    surface.style.opacity = '0';
    originalLayer.style.opacity = '1'; originalLayer.style.transform = 'scale(1)'; originalLayer.inert = false;
    capsule.style.opacity = '0'; capsule.style.transform = 'translate(-50%,-50%) translateY(6px)'; capsule.inert = true; capsule.setAttribute('aria-hidden', 'true');
    navbar.style.visibility = 'hidden'; navbar.setAttribute('aria-hidden', 'true'); navbar.inert = true;
  }

  lockNavMorphForNavigation = () => {
    if (reducedMotion.matches || locked) return false;
    if (!outer.classList.contains('is-active') || scrollY <= start) return false;
    measure();
    ticking = false;
    closeNavSubmenus();
    locked = true;
    navigationLocked = true;
    return true;
  };

  isNavMorphNavigationLocked = () => navigationLocked;

  finishNavMorphAfterNavigation = () => new Promise(resolve => {
    if (!navigationLocked) { resolve(false); return; }
    navigationLocked = false;
    const duration = reducedMotion.matches ? 0 : 460;
    animateOuterToExpanded(duration).then(() => {
      finishExpandedVisual();
      resolve(true);
    });
  });

  lockNavMorphForSharedTitle = () => {
    if (reducedMotion.matches) return false;
    if (locked) return true;
    measure();
    ticking = false;
    closeNavSubmenus();
    if (!outer.classList.contains('is-active')) pinExpandedOverlay(navbar.getBoundingClientRect());
    outer.classList.add('is-active', 'is-glass'); outer.setAttribute('aria-hidden', 'false'); outer.inert = false;
    locked = true;
    return true;
  };

  getNavMorphLandingTop = () => {
    if (!locked || !outer.classList.contains('is-active')) return null;
    return outer.getBoundingClientRect().bottom + 18;
  };

  settleNavMorphAfterSharedTitle = () => new Promise(resolve => {
    if (!locked) {
      if (!reducedMotion.matches && scrollY > 0) window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      resolve(false);
      return;
    }
    const duration = reducedMotion.matches ? 0 : 460;
    if (scrollY > 0) {
      try { window.scrollTo({ top: 0, left: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' }); }
      catch { window.scrollTo(0, 0); }
    }
    animateOuterToExpanded(duration).then(() => {
      const waitStartedAt = performance.now();
      const check = () => {
        if (Math.abs(scrollY) <= 1 || performance.now() - waitStartedAt > 700) {
          if (Math.abs(scrollY) > 1) {
            try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
            catch { window.scrollTo(0, 0); }
          }
          finishExpandedVisual();
          resolve(true);
          return;
        }
        requestAnimationFrame(check);
      };
      check();
    });
  });

  measure(); update(); updateThemeButtons(); hideUnavailablePluginLinks();
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', () => { measure(); request(); }, { passive: true });
  document.fonts?.ready.then(() => { measure(); request(); });
}

function generateToc(signal) {
  const toc = document.getElementById('article-toc');
  const article = document.getElementById('article-content');
  if (!toc || !article) return;
  const headings = [...article.querySelectorAll('h2,h3')].filter(heading => !heading.closest('.comments-section'));
  toc.replaceChildren();
  if (!headings.length) { toc.closest('.widget')?.setAttribute('hidden', ''); return; }
  const links = headings.map((heading, index) => {
    if (!heading.id) heading.id = `section-${index + 1}`;
    const link = document.createElement('a'); link.href = `#${heading.id}`; link.textContent = heading.textContent.trim(); link.className = heading.tagName === 'H3' ? 'level-3' : '';
    toc.append(link); return link;
  });
  const setActive = id => links.forEach(link => link.classList.toggle('is-active', link.hash === `#${id}`));
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) setActive(visible.target.id);
    }, { rootMargin: '-12% 0px -70% 0px', threshold: [0, 1] });
    headings.forEach(heading => observer.observe(heading));
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0'; document.body.append(area); area.select();
  const copied = document.execCommand('copy'); area.remove(); if (!copied) throw new Error('copy failed');
}


function splitTableRow(line) {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|')) row = row.slice(0, -1);
  const cells = [];
  let current = '';
  let depth = 0;
  let quote = '';
  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    if (char === '\\' && row[i + 1] === '|') { current += '|'; i++; continue; }
    if (quote) { current += char; if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; current += char; continue; }
    if (char === '<') { depth++; current += char; continue; }
    if (char === '>' && depth > 0) { depth--; current += char; continue; }
    if (char === '|' && depth === 0) { cells.push(current.trim()); current = ''; continue; }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparator(line) {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, '')));
}

function buildMarkdownTable(lines) {
  const header = splitTableRow(lines[0]);
  const separators = splitTableRow(lines[1]);
  if (header.length < 2 || separators.length !== header.length) return null;
  const alignments = separators.map(cell => {
    const value = cell.replace(/\s+/g, '');
    if (value.startsWith(':') && value.endsWith(':')) return 'center';
    if (value.endsWith(':')) return 'right';
    if (value.startsWith(':')) return 'left';
    return '';
  });
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const headRow = document.createElement('tr');
  header.forEach((cell, index) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.innerHTML = cell;
    if (alignments[index]) th.style.textAlign = alignments[index];
    headRow.append(th);
  });
  head.append(headRow);
  table.append(head);
  const body = document.createElement('tbody');
  lines.slice(2).forEach(line => {
    const cells = splitTableRow(line);
    if (!cells.some(cell => cell)) return;
    const row = document.createElement('tr');
    header.forEach((_, index) => {
      const td = document.createElement('td');
      td.innerHTML = cells[index] || '';
      if (alignments[index]) td.style.textAlign = alignments[index];
      row.append(td);
    });
    body.append(row);
  });
  table.append(body);
  return table;
}

function repairProjectTables() {
  const content = document.querySelector('.project-detail-content');
  if (!content) return;
  const parents = new Set([...content.querySelectorAll('p')].map(paragraph => paragraph.parentElement));
  parents.forEach(parent => {
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const entries = [];
      run.forEach(paragraph => {
        const indices = [];
        paragraph.innerHTML.replace(/<br\s*\/?>/gi, '\n').split(/\r?\n/).map(line => line.trim()).filter(Boolean).forEach(line => {
          indices.push(entries.length);
          entries.push({ line, paragraph });
        });
        paragraph._tableLineIndices = indices;
      });
      let index = 0;
      while (index < entries.length) {
        if (!entries[index].line.includes('|') || index + 1 >= entries.length || !isTableSeparator(entries[index + 1].line)) { index++; continue; }
        const header = splitTableRow(entries[index].line);
        const separators = splitTableRow(entries[index + 1].line);
        if (header.length < 2 || separators.length !== header.length) { index++; continue; }
        let end = index + 2;
        while (end < entries.length && entries[end].line.includes('|')) end++;
        const involved = [...new Set(entries.slice(index, end).map(entry => entry.paragraph))];
        const valid = involved.every(paragraph => paragraph._tableLineIndices.every(lineIndex => lineIndex >= index && lineIndex < end));
        if (!valid) { index++; continue; }
        const table = buildMarkdownTable(entries.slice(index, end).map(entry => entry.line));
        if (table) {
          const wrap = document.createElement('div');
          wrap.className = 'table-wrap';
          wrap.append(table);
          involved[0].before(wrap);
          involved.forEach(paragraph => paragraph.remove());
        }
        index = end;
      }
      run.forEach(paragraph => { delete paragraph._tableLineIndices; });
      run = [];
    };
    [...parent.children].forEach(child => {
      if (child.tagName === 'P') run.push(child);
      else flush();
    });
    flush();
  });
}

function parseProjectGithubRepo(article) {
  const links = article.querySelectorAll('.project-hero .hero-actions a[href]');
  for (const link of links) {
    try {
      const url = new URL(link.getAttribute('href'), location.origin);
      if (!/(^|\.)github\.com$/i.test(url.hostname)) continue;
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length < 2) continue;
      const owner = parts[0];
      const repo = parts[1].replace(/\.git$/i, '');
      if (owner && repo) return { owner, repo };
    } catch {}
  }
  return null;
}

function isProjectMediaParagraph(element) {
  if (!element || element.tagName !== 'P') return false;
  let hasImage = false;
  const allowed = node => {
    if (node.nodeType === Node.TEXT_NODE) return !node.textContent.trim();
    if (node.nodeName === 'IMG' || node.nodeName === 'BR') return true;
    if (node.nodeName === 'A' && node.querySelector('img')) {
      return [...node.childNodes].every(child => child.nodeType === Node.TEXT_NODE ? !child.textContent.trim() : child.nodeName === 'IMG');
    }
    return false;
  };
  for (const node of element.childNodes) {
    if (!allowed(node)) return false;
    if (node.nodeName === 'IMG' || node.querySelector?.('img')) hasImage = true;
  }
  return hasImage;
}

function isProjectShortText(element) {
  if (!element || element.tagName !== 'P' || element.querySelector('img')) return false;
  if (element.querySelector('h1,h2,h3,h4,ul,ol,pre,blockquote,table,div')) return false;
  const text = element.textContent.trim();
  return text.length > 0 && text.length <= 180 && !text.includes('\n');
}

function isProjectLinkNav(element) {
  if (!element || element.tagName !== 'P' || element.querySelector('img')) return false;
  const links = [...element.querySelectorAll('a')];
  if (links.length < 2) return false;
  const clone = element.cloneNode(true);
  clone.querySelectorAll('a').forEach(link => link.remove());
  if (clone.textContent.replace(/[\s·•|｜/、,，\-]+/g, '')) return false;
  return element.textContent.replace(/\s+/g, '').length <= 260;
}

function githubHeadingSlug(text) {
  return text.trim().toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

function enhanceProjectDetail() {
  const content = document.querySelector('.project-detail-content');
  if (!content) return;
  content.classList.add('project-md-github');
  const article = content.closest('article') || document;
  const repo = parseProjectGithubRepo(article);
  const rawRoot = repo ? `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/HEAD/` : '';
  const blobRoot = repo ? `https://github.com/${repo.owner}/${repo.repo}/blob/HEAD/` : '';
  if (repo) {
    content.querySelectorAll('img[src]').forEach(img => {
      const source = img.getAttribute('src') || '';
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(source) || !source) return;
      const relative = source.replace(/^\/+/, '');
      try {
        img.setAttribute('src', new URL(relative, rawRoot).href);
      } catch { return; }
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
    });
    content.querySelectorAll('a[href]').forEach(link => {
      const href = link.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('/') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return;
      const [rawPath, hash = ''] = href.split('#');
      if (!rawPath) return;
      const path = rawPath.replace(/^\.\//, '').replace(/^\/+/, '');
      try {
        const base = rawPath.endsWith('/') ? blobRoot.replace('/blob/', '/tree/') : blobRoot;
        link.setAttribute('href', new URL(path, base).href + (hash ? `#${hash}` : ''));
      } catch {}
    });
  }
  const usedIds = new Map();
  content.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(heading => {
    if (heading.id) return;
    const slug = githubHeadingSlug(heading.textContent) || 'section';
    const count = usedIds.get(slug) || 0;
    usedIds.set(slug, count + 1);
    heading.id = count ? `${slug}-${count}` : slug;
  });
  const mediaParagraphs = [...content.querySelectorAll('p')].filter(isProjectMediaParagraph);
  mediaParagraphs.forEach(paragraph => {
    paragraph.classList.add('project-md-media');
    const images = [...paragraph.querySelectorAll('img')];
    images.forEach(img => {
      let host = '';
      try { host = new URL(img.getAttribute('src') || '', location.href).hostname; } catch {}
      const smallBadge = images.length > 1 || img.hasAttribute('width') || img.hasAttribute('height') || /(^|\.)(shields\.io|badgen\.net)$/i.test(host);
      if (smallBadge) img.setAttribute('data-no-lazy', '');
    });
  });
  const children = [...content.children];
  const first = children[0];
  if (!first) return;
  if (first.tagName === 'DIV' && first.querySelector('h1') && first.children.length <= 4) {
    first.classList.add('project-md-center');
    return;
  }
  const marks = [];
  if (isProjectMediaParagraph(first)) {
    const startsWithBadges = first.querySelectorAll('img').length > 1;
    marks.push(first);
    let index = 1;
    let hasHeading = false;
    let hasSubtitle = false;
    if (children[index]?.tagName === 'H1') {
      marks.push(children[index]);
      hasHeading = true;
      index++;
    }
    if (children[index] && isProjectShortText(children[index])) {
      marks.push(children[index]);
      hasSubtitle = true;
      index++;
    }
    while (children[index] && marks.length < 6 && (isProjectMediaParagraph(children[index]) || isProjectLinkNav(children[index]))) {
      marks.push(children[index]);
      index++;
    }
    if (!(hasHeading || hasSubtitle || startsWithBadges)) return;
  } else if (first.tagName === 'H1') {
    if (!isProjectShortText(children[1])) return;
    const badgeParagraph = children[2];
    if (!isProjectMediaParagraph(badgeParagraph) || badgeParagraph.querySelectorAll('img').length < 2) return;
    marks.push(first, children[1], badgeParagraph);
    let index = 3;
    while (children[index] && marks.length < 6 && (isProjectMediaParagraph(children[index]) || isProjectLinkNav(children[index]))) {
      marks.push(children[index]);
      index++;
    }
  } else {
    return;
  }
  marks.forEach(element => element.classList.add('project-md-center'));
}

function enhanceArticle(signal) {
  const article = document.getElementById('article-content');
  if (!article) return;
  article.querySelectorAll('table').forEach(table => {
    if (table.parentElement?.classList.contains('table-wrap') || table.closest('.halo-table-wrapper')) return;
    const wrap = document.createElement('div'); wrap.className = 'table-wrap'; table.before(wrap); wrap.append(table);
  });
  article.querySelectorAll('pre').forEach(pre => {
    if (!pre.hasAttribute('tabindex')) pre.setAttribute('tabindex', '0');
    const language = pre.querySelector('code')?.className.match(/language-([\w-]+)/)?.[1] || 'code';
    pre.dataset.language = language;
    let block = pre.closest('.code-block');
    let bar = block?.querySelector(':scope > .code-block-bar');
    if (!block) {
      block = document.createElement('div'); block.className = 'code-block';
      bar = document.createElement('div'); bar.className = 'code-block-bar';
      const label = document.createElement('span'); label.className = 'code-block-lang'; label.textContent = language;
      bar.append(label);
      pre.before(block); block.append(bar); block.append(pre);
    } else if (!bar) {
      bar = document.createElement('div'); bar.className = 'code-block-bar';
      const label = document.createElement('span'); label.className = 'code-block-lang'; label.textContent = language;
      bar.append(label); block.prepend(bar);
    } else {
      let label = bar.querySelector('.code-block-lang');
      if (!label) { label = document.createElement('span'); label.className = 'code-block-lang'; bar.prepend(label); }
      label.textContent = language;
    }
    if (article.dataset.enableCopy === 'true' && !bar.querySelector('.copy-button')) {
      const button = document.createElement('button'); button.className = 'copy-button'; button.type = 'button'; button.textContent = '复制代码';
      button.addEventListener('click', async () => {
        try { await copyText(pre.querySelector('code')?.textContent || pre.textContent); button.textContent = '已复制'; showToast('代码已复制'); setTimeout(() => { button.textContent = '复制代码'; }, 1800); }
        catch { showToast('复制失败，请手动选择代码'); }
      }, { signal }); bar.append(button);
    }
  });
  article.querySelectorAll('a[href]').forEach(link => {
    if (!sameOrigin(link.href)) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
  });
  generateToc(signal);
  const main = article.closest('[data-progress]');
  const progress = document.getElementById('reading-progress');
  if (main?.dataset.progress === 'true' && progress) {
    progress.hidden = false;
    const update = () => {
      const rect = article.getBoundingClientRect();
      const total = Math.max(1, article.offsetHeight - innerHeight * .65);
      const current = Math.min(total, Math.max(0, -rect.top + innerHeight * .18));
      progress.style.width = `${current / total * 100}%`;
    };
    window.addEventListener('scroll', update, { passive: true, signal }); window.addEventListener('resize', update, { passive: true, signal }); update();
  }
}

function initializeCommentScripts(container, isNavigation) {
  if (!isNavigation) return;
  container.querySelectorAll('.comments-section script').forEach(script => {
    if (script.src && [...document.scripts].some(item => item !== script && item.src === script.src)) { script.remove(); return; }
    const replacement = document.createElement('script');
    for (const { name, value } of script.attributes) replacement.setAttribute(name, value);
    replacement.textContent = script.textContent;
    script.replaceWith(replacement);
  });
}

function initializeCommentEnhancement(signal) {
  commentEnhancementCleanup?.();
  commentEnhancementCleanup = null;
  if (!('MutationObserver' in window)) return;
  const sections = [...document.querySelectorAll('.comments-section')];
  if (!sections.length) return;

  const observedRoots = new WeakSet();
  const autoExpanded = new WeakSet();
  const loadAttempts = new WeakMap();
  const observers = [];
  let scanScheduled = false;

  const observeRoot = root => {
    if (!root || observedRoots.has(root)) return;
    observedRoots.add(root);
    const observer = new MutationObserver(scheduleScan);
    observer.observe(root, { childList: true, subtree: true });
    observers.push(observer);
  };

  const expandReplies = host => {
    if (host.detail || host.configMapData?.basic?.withReplies) return;
    if (host.showReplies || host.showReplyForm) { autoExpanded.add(host); return; }
    if (autoExpanded.has(host)) return;
    if ((host.comment?.status?.visibleReplyCount || 0) > 0) {
      autoExpanded.add(host);
      host.showReplies = true;
    }
  };

  const loadAllReplies = host => {
    if (host.targetOnly || host.loading || !host.hasNext) return;
    const button = host.shadowRoot?.querySelector('.replies-next .replies-next-button');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    const attempts = loadAttempts.get(host) || 0;
    if (attempts >= 20) return;
    loadAttempts.set(host, attempts + 1);
    button.click();
  };

  const scanHost = host => {
    const shadowRoot = host.shadowRoot;
    if (!shadowRoot) return;
    observeRoot(shadowRoot);
    const tag = host.tagName.toLowerCase();
    if (tag === 'comment-item') expandReplies(host);
    else if (tag === 'comment-replies') loadAllReplies(host);
    scanTree(shadowRoot);
  };

  const scanTree = root => {
    for (const node of root.querySelectorAll('*')) {
      if (node.shadowRoot) scanHost(node);
    }
  };

  const scanNow = () => {
    if (signal.aborted) return;
    sections.forEach(section => { if (section.isConnected) scanTree(section); });
  };

  const scheduleScan = () => {
    if (signal.aborted || scanScheduled) return;
    scanScheduled = true;
    queueMicrotask(() => {
      scanScheduled = false;
      scanNow();
    });
  };

  const outerObserver = new MutationObserver(scheduleScan);
  sections.forEach(section => outerObserver.observe(section, { childList: true, subtree: true }));
  observers.push(outerObserver);

  commentEnhancementCleanup = () => {
    observers.forEach(observer => observer.disconnect());
    observers.length = 0;
  };

  signal.addEventListener('abort', commentEnhancementCleanup, { once: true });
  scanNow();
}

function initializeApplicationForm() {
  const form = document.getElementById('link-application-form');
  const params = new URLSearchParams(location.search);
  const applied = params.get('applied');
  if (applied) {
    const message = params.get('message') || (applied === 'success' ? '申请已提交，请等待站长审核。' : applied === 'disabled' ? '友链申请暂未开放。' : '提交未完成，请检查填写内容。');
    showToast(message, applied === 'success' ? 'success' : 'error');
    const target = document.querySelector('[data-application-message]'); if (target) { target.textContent = message; target.className = `form-message ${applied === 'success' ? 'success' : 'error'}`; }
  }
  document.querySelector('[data-captcha-refresh]')?.addEventListener('click', () => {
    const image = document.querySelector('[data-captcha-image]'); if (image) image.src = `/links/apply/captcha?t=${Date.now()}`;
  });
  if (!form) return;
  form.addEventListener('submit', async event => {
    if (!window.fetch || !form.checkValidity()) return;
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]'); const message = form.querySelector('[data-application-message]');
    submit.disabled = true; submit.textContent = '正在提交…'; if (message) message.textContent = '正在提交，请不要重复操作。';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new URLSearchParams(new FormData(form)),
        credentials: 'same-origin',
        redirect: 'follow',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (swup) swup.navigate(response.url); else location.assign(response.url);
    } catch {
      submit.disabled = false; submit.textContent = '提交申请';
      if (message) { message.textContent = '提交结果未确认，请刷新页面核对后再操作，避免重复提交。'; message.className = 'form-message error'; }
    }
  });
}

const codeTokenPattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;

function heroCodeSegments(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) return [{ text, className: 'code-comment' }];
  const segments = [];
  let last = 0;
  let match;
  codeTokenPattern.lastIndex = 0;
  while ((match = codeTokenPattern.exec(text)) !== null) {
    if (match.index > last) segments.push({ text: text.slice(last, match.index), className: '' });
    if (match[1]) {
      segments.push({ text: match[1], className: match[2] ? 'code-key' : 'code-string' });
      if (match[2]) segments.push({ text: match[2], className: '' });
    } else {
      segments.push({ text: match[0], className: 'code-value' });
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), className: '' });
  return segments;
}

function highlightHeroCodeLine(target) {
  const text = target.textContent || '';
  const segments = heroCodeSegments(text);
  if (!segments.length) { target.replaceChildren(); return; }
  const fragment = document.createDocumentFragment();
  segments.forEach(segment => {
    if (!segment.className) { fragment.append(segment.text); return; }
    const token = document.createElement('span');
    token.className = segment.className;
    token.textContent = segment.text;
    fragment.append(token);
  });
  target.replaceChildren(fragment);
}

function heroCodeChars(text) {
  const chars = [];
  heroCodeSegments(text).forEach(segment => {
    for (const char of segment.text) chars.push({ char, className: segment.className });
  });
  return chars;
}

function enhanceHeroCode() {
  document.querySelectorAll('.code-window .code-line .code-text').forEach(highlightHeroCodeLine);
}

function typewriterDelay(ms, signal) {
  return new Promise(resolve => {
    if (signal?.aborted) { resolve(); return; }
    const timer = window.setTimeout(done, ms);
    function done() {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      resolve();
    }
    function abort() {
      window.clearTimeout(timer);
      resolve();
    }
    signal?.addEventListener('abort', abort, { once: true });
  });
}

function keepTypewriterCursorVisible(cursor) {
  const pre = cursor.closest('pre');
  if (!pre) return;
  const preRect = pre.getBoundingClientRect();
  const cursorRect = cursor.getBoundingClientRect();
  const padding = Number.parseFloat(getComputedStyle(pre).paddingRight) || 0;
  const visibleRight = preRect.right - padding - 6;
  if (cursorRect.right > visibleRight) pre.scrollLeft += cursorRect.right - visibleRight + 14;
}

async function initializeHeroTypewriter(signal) {
  const tagline = document.querySelector('.hero-tagline');
  const codeWindow = document.querySelector('.hero .code-window');
  if (!tagline && !codeWindow) return;
  const taglineText = tagline?.querySelector(':scope > span:not(.typing-cursor)') || null;
  const taglineFull = taglineText ? taglineText.dataset.typewriterText ?? taglineText.textContent : '';
  if (taglineText) taglineText.dataset.typewriterText = taglineFull;
  const codeLines = codeWindow ? [...codeWindow.querySelectorAll('.code-line')].map(line => {
    const target = line.querySelector('.code-text');
    if (!target) return null;
    const text = target.dataset.typewriterText ?? target.textContent ?? '';
    target.dataset.typewriterText = text;
    return { line, target, text };
  }).filter(Boolean) : [];
  if (reducedMotion.matches) {
    if (taglineText) taglineText.textContent = taglineFull;
    codeLines.forEach(item => {
      item.target.textContent = item.text;
      highlightHeroCodeLine(item.target);
    });
    return;
  }
  if (signal?.aborted) return;
  if (taglineText) taglineText.replaceChildren();
  let codeCursor = null;
  if (codeLines.length) {
    codeLines.forEach(item => item.target.replaceChildren());
    codeCursor = codeWindow.querySelector('.code-cursor');
    if (!codeCursor) {
      codeCursor = document.createElement('span');
      codeCursor.className = 'typing-cursor code-cursor';
      codeCursor.setAttribute('aria-hidden', 'true');
    }
    codeLines[0].line.append(codeCursor);
  }
  await typewriterDelay(140, signal);
  if (signal?.aborted) return;
  const taglineChars = taglineText ? Array.from(taglineFull) : [];
  const codeScripts = codeLines.map(item => heroCodeChars(item.text));
  const typeTagline = async () => {
    if (!taglineText) return;
    for (const char of taglineChars) {
      if (signal?.aborted) return;
      taglineText.append(char);
      await typewriterDelay(50, signal);
    }
  };
  const typeCode = async () => {
    if (!codeLines.length) return;
    const linePause = 70;
    for (let lineIndex = 0; lineIndex < codeLines.length; lineIndex += 1) {
      const item = codeLines[lineIndex];
      if (signal?.aborted) return;
      const pre = item.line.closest('pre');
      if (pre) pre.scrollLeft = 0;
      item.line.append(codeCursor);
      codeCursor.style.visibility = '';
      let run = null;
      let activeClass = null;
      for (const entry of codeScripts[lineIndex]) {
        if (signal?.aborted) return;
        if (!run || entry.className !== activeClass) {
          run = document.createElement('span');
          if (entry.className) run.className = entry.className;
          item.target.append(run);
          activeClass = entry.className;
        }
        run.append(entry.char);
        keepTypewriterCursorVisible(codeCursor);
        await typewriterDelay(18, signal);
      }
      if (signal?.aborted) return;
      highlightHeroCodeLine(item.target);
      if (lineIndex < codeLines.length - 1) await typewriterDelay(linePause, signal);
    }
  };
  await Promise.all([typeTagline(), typeCode()]);
}

function renderGithubCalendar(container, contributions) {
  const byDate = new Map();
  contributions.forEach(item => {
    if (!item?.date) return;
    byDate.set(item.date, {
      count: Math.max(0, Number(item.count) || 0),
      level: Math.min(4, Math.max(0, Number(item.level) || 0))
    });
  });
  const dates = [...byDate.keys()].sort();
  if (!dates.length) return false;
  const parseDate = key => {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day);
  };
  const formatDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const start = parseDate(dates[0]);
  start.setDate(start.getDate() - start.getDay());
  const end = parseDate(dates[dates.length - 1]);
  end.setDate(end.getDate() + (6 - end.getDay()));
  const weeks = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const week = [];
    for (let day = 0; day < 7; day += 1) {
      const key = formatDate(cursor);
      const entry = byDate.get(key);
      week.push({ date: key, count: entry?.count || 0, level: entry?.level || 0 });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  const cellSize = 10;
  const step = 12;
  const left = 32;
  const top = 22;
  const width = left + weeks.length * step - 2;
  const height = top + 7 * step - 2;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let lastLabelIndex = -10;
  weeks.forEach((week, index) => {
    const firstOfMonth = week.find(day => parseDate(day.date).getDate() === 1);
    if (!firstOfMonth) return;
    if (index - lastLabelIndex < 3) return;
    monthLabels.push({ index, label: monthNames[parseDate(firstOfMonth.date).getMonth()] });
    lastLabelIndex = index;
  });
  const firstMonth = parseDate(dates[0]).getMonth();
  if (!monthLabels.length || monthLabels[0].index > 1) {
    monthLabels.unshift({ index: 0, label: monthNames[firstMonth] });
  }
  const monthMarkup = monthLabels.map(item => `<text class="github-month" x="${left + item.index * step}" y="14">${item.label}</text>`).join('');
  const dayMarkup = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].map(([row, label]) => `<text class="github-day" x="0" y="${top + row * step + 10}">${label}</text>`).join('');
  const cellMarkup = weeks.map((week, weekIndex) => week.map((day, dayIndex) => `<rect class="github-cell github-level-${day.level}" x="${left + weekIndex * step}" y="${top + dayIndex * step}" width="${cellSize}" height="${cellSize}" rx="2"><title>${day.date} · ${day.count} 次贡献</title></rect>`).join('')).join('');
  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="GitHub 提交日历"><g>${monthMarkup}${dayMarkup}${cellMarkup}</g></svg>`;
  return true;
}

function initializeGithubCalendar(signal) {
  const card = document.querySelector('.github-card[data-github-user]');
  if (!card) return;
  const calendar = card.querySelector('[data-github-calendar]');
  const totalLabel = card.querySelector('[data-github-total]');
  const username = (card.dataset.githubUser || '').trim().replace(/^@+/, '');
  if (!calendar || !username) return;
  const renderState = message => {
    calendar.replaceChildren();
    const state = document.createElement('div');
    state.className = 'github-state';
    state.textContent = message;
    calendar.append(state);
  };
  const draw = data => {
    const contributions = Array.isArray(data?.contributions) ? data.contributions : [];
    if (!contributions.length || !renderGithubCalendar(calendar, contributions)) {
      renderState('暂时无法获取 GitHub 贡献数据');
      if (totalLabel) totalLabel.textContent = '数据加载失败';
      return;
    }
    const total = typeof data.total === 'number' ? data.total : data.total?.lastYear ?? contributions.reduce((sum, day) => sum + (Number(day.count) || 0), 0);
    if (totalLabel) totalLabel.textContent = `近一年 ${total} 次贡献`;
  };
  const cacheKey = `tinye-github-${username.toLowerCase()}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
    if (cached?.payload && cached?.time && Date.now() - cached.time < 1800000) {
      draw(cached.payload);
      return;
    }
  } catch {}
  renderState('正在加载贡献日历…');
  if (totalLabel) totalLabel.textContent = '正在统计…';
  fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`, { signal })
    .then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(data => {
      if (signal?.aborted) return;
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), payload: data })); } catch {}
      draw(data);
    })
    .catch(error => {
      if (signal?.aborted || error?.name === 'AbortError') return;
      renderState('暂时无法获取 GitHub 贡献数据');
      if (totalLabel) totalLabel.textContent = '数据加载失败';
    });
}

function lazyImagesEnabled() {
  return body.dataset.imageLazy !== 'false';
}

function isLazyImageTarget(img) {
  if (!(img instanceof HTMLImageElement)) return false;
  if (img.matches('.brand-logo,.beian-link img,[data-captcha-image],.captcha-image img,[data-no-lazy]')) return false;
  if (img.closest('[data-no-lazy],.page-loading')) return false;
  const rect = img.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0 && Math.max(rect.width, rect.height) < LAZY_MIN_EDGE) return false;
  return true;
}

function lazyNeedsFluidBox(img) {
  if (!img.closest('.article-body .halo-content') && !img.matches('.article-body > img.article-cover')) return false;
  if (img.hasAttribute('width') || img.hasAttribute('height') || img.style.width || img.style.height || img.style.aspectRatio) return false;
  return img.getBoundingClientRect().height < 2;
}

function lazyPlaceholderUrl() {
  const customPlaceholder = body.dataset.lazyPlaceholder?.trim();
  if (customPlaceholder) return customPlaceholder;
  return reducedMotion.matches ? lazyFishRowStaticUrl : lazyFishRowUrl;
}

function createLazyImageObserver(signal) {
  lazyImageObserver?.disconnect();
  lazyImageObserver = null;
  if (!('IntersectionObserver' in window)) return;
  lazyImageObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) loadLazyImage(entry.target, signal);
    });
  }, { rootMargin: `${LAZY_ROOT_MARGIN}px 0px`, threshold: 0 });
}

function finishLazyImage(img) {
  if (!img) return;
  const wasPending = img.classList.contains('lazy-media-pending');
  img.dataset.lazyState = 'done';
  lazyImageObserver?.unobserve(img);
  img.classList.remove('lazy-media-pending', 'lazy-media-fluid', 'lazy-media-failed');
  if (!wasPending || reducedMotion.matches) return;
  img.classList.remove('lazy-media-reveal');
  void img.offsetWidth;
  img.classList.add('lazy-media-reveal');
  window.setTimeout(() => img.classList.remove('lazy-media-reveal'), 460);
}

function failLazyImage(img) {
  if (!img) return;
  img.dataset.lazyState = 'failed';
  lazyImageObserver?.unobserve(img);
  const source = img.dataset.lazySrc || '';
  const srcset = img.dataset.lazySrcset || '';
  delete img.dataset.lazySrc;
  delete img.dataset.lazySrcset;
  img.classList.remove('lazy-media-pending', 'lazy-media-fluid', 'lazy-media-reveal');
  img.classList.add('lazy-media-failed');
  if (srcset) img.setAttribute('srcset', srcset);
  if (source) img.setAttribute('src', source);
  else if (srcset) img.removeAttribute('src');
}

function loadLazyImage(img, signal) {
  if (!img || img.dataset.lazyState !== 'deferred') return;
  const source = img.dataset.lazySrc || '';
  const srcset = img.dataset.lazySrcset || '';
  img.dataset.lazyState = 'loading';
  lazyImageObserver?.unobserve(img);
  const loader = new Image();
  if (img.hasAttribute('sizes')) loader.sizes = img.getAttribute('sizes');
  if (srcset) loader.srcset = srcset;
  loader.decoding = 'async';
  let finished = false;
  const fail = () => {
    if (finished || signal?.aborted || img.dataset.lazyState !== 'loading') return;
    finished = true;
    failLazyImage(img);
  };
  const complete = async () => {
    if (finished || signal?.aborted || img.dataset.lazyState !== 'loading') return;
    finished = true;
    try { await loader.decode?.(); } catch {}
    if (signal?.aborted || img.dataset.lazyState !== 'loading') return;
    delete img.dataset.lazySrc;
    delete img.dataset.lazySrcset;
    img.loading = 'eager';
    if (srcset) img.setAttribute('srcset', srcset);
    if (source) img.setAttribute('src', source);
    else if (srcset) img.removeAttribute('src');
    try { await img.decode?.(); } catch {}
    if (signal?.aborted || img.dataset.lazyState !== 'loading') return;
    finishLazyImage(img);
  };
  loader.addEventListener('load', complete, { once: true });
  loader.addEventListener('error', fail, { once: true });
  if (source) loader.src = source;
  else if (srcset) loader.srcset = srcset;
  if (loader.complete && loader.naturalWidth > 0) complete();
  else if (loader.complete) window.setTimeout(() => { if (!finished && loader.complete && loader.naturalWidth === 0) fail(); }, 0);
}

function prepareLazyImage(img, signal) {
  if (!isLazyImageTarget(img) || img.dataset.lazyReady === 'true') return;
  img.dataset.lazyReady = 'true';
  if (img.complete && img.naturalWidth > 0) {
    img.classList.remove('lazy-media-pending', 'lazy-media-fluid');
    return;
  }
  const source = img.getAttribute('src');
  const srcset = img.getAttribute('srcset');
  if (!source && !srcset) return;
  if (lazyNeedsFluidBox(img)) img.classList.add('lazy-media-fluid');
  img.classList.add('lazy-media-pending');
  img.dataset.lazyState = 'deferred';
  img.dataset.lazySrc = source || '';
  if (srcset) img.dataset.lazySrcset = srcset;
  img.removeAttribute('srcset');
  img.loading = 'eager';
  img.setAttribute('src', lazyPlaceholderUrl());
  const rect = img.getBoundingClientRect();
  const hasBox = rect.width > 0 && rect.height > 0;
  const nearViewport = hasBox && rect.top < innerHeight + LAZY_ROOT_MARGIN && rect.bottom > -LAZY_ROOT_MARGIN;
  if (nearViewport) {
    loadLazyImage(img, signal);
    return;
  }
  if (lazyImageObserver) lazyImageObserver.observe(img);
  else loadLazyImage(img, signal);
}

function disableLazyImages() {
  lazyImageObserver?.disconnect();
  lazyImageObserver = null;
  document.querySelectorAll('img').forEach(img => {
    const source = img.dataset.lazySrc || '';
    const srcset = img.dataset.lazySrcset || '';
    if ((img.dataset.lazyState === 'deferred' || img.dataset.lazyState === 'loading') && (source || srcset)) {
      if (srcset) img.setAttribute('srcset', srcset);
      if (source) img.setAttribute('src', source);
    }
    delete img.dataset.lazySrc;
    delete img.dataset.lazySrcset;
    img.classList.remove('lazy-media-pending', 'lazy-media-fluid', 'lazy-media-reveal', 'lazy-media-failed');
    delete img.dataset.lazyState;
    delete img.dataset.lazyReady;
    if (img.loading === 'lazy') img.loading = 'eager';
  });
}

function setupLazyImages(signal) {
  if (!lazyImagesEnabled()) {
    disableLazyImages();
    return;
  }
  createLazyImageObserver(signal);
  document.querySelectorAll('img').forEach(img => prepareLazyImage(img, signal));
}

function observeLazyImages(nodes, signal) {
  if (!lazyImagesEnabled()) return;
  nodes.forEach(node => {
    if (node instanceof HTMLImageElement) prepareLazyImage(node, signal);
    else node.querySelectorAll?.('img').forEach(img => prepareLazyImage(img, signal));
  });
}

const LIGHTBOX_MIN_SCALE = 1;
const LIGHTBOX_MAX_SCALE = 5;
const LIGHTBOX_SELECTOR = '.article-body .halo-content img,.article-cover img,.about-content .halo-content img';
let lightbox = null;
let lightboxStage = null;
let lightboxImage = null;
let lightboxCloseButton = null;
let lightboxTrigger = null;
let lightboxCloseTimer = 0;
let lightboxSuppressClickUntil = 0;
let lightboxState = { scale: 1, x: 0, y: 0 };
let lightboxPointers = new Map();
let lightboxPinch = null;
let lightboxDrag = null;

function clampLightboxScale(value) {
  return Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, value));
}

function lightboxBaseCenter() {
  const rect = lightboxStage.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function clampLightboxPan() {
  const baseWidth = lightboxImage.clientWidth || 0;
  const baseHeight = lightboxImage.clientHeight || 0;
  const maxX = Math.max(0, (baseWidth * lightboxState.scale - lightboxStage.clientWidth) / 2);
  const maxY = Math.max(0, (baseHeight * lightboxState.scale - lightboxStage.clientHeight) / 2);
  lightboxState.x = Math.min(maxX, Math.max(-maxX, lightboxState.x));
  lightboxState.y = Math.min(maxY, Math.max(-maxY, lightboxState.y));
}

function applyLightboxTransform() {
  if (!lightboxImage) return;
  lightboxImage.style.transform = `translate3d(${lightboxState.x}px,${lightboxState.y}px,0) scale(${lightboxState.scale})`;
  lightbox?.classList.toggle('is-zoomed', lightboxState.scale > 1.01);
}

function resetLightboxState() {
  lightboxState = { scale: 1, x: 0, y: 0 };
  lightboxPointers.clear();
  lightboxPinch = null;
  lightboxDrag = null;
  lightbox?.classList.remove('is-interacting', 'is-zoomed');
  applyLightboxTransform();
}

function zoomLightboxAt(clientX, clientY, nextScale) {
  const scale = clampLightboxScale(nextScale);
  if (Math.abs(scale - lightboxState.scale) < 0.0001) return;
  const base = lightboxBaseCenter();
  const ratio = scale / lightboxState.scale;
  lightboxState.x = clientX - base.x - (clientX - base.x - lightboxState.x) * ratio;
  lightboxState.y = clientY - base.y - (clientY - base.y - lightboxState.y) * ratio;
  lightboxState.scale = scale;
  clampLightboxPan();
  applyLightboxTransform();
}

function beginLightboxPinch() {
  const points = [...lightboxPointers.values()];
  if (points.length < 2) { lightboxPinch = null; return; }
  const [first, second] = points;
  const base = lightboxBaseCenter();
  const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
  const distance = Math.hypot(second.x - first.x, second.y - first.y) || 1;
  lightboxPinch = {
    distance,
    scale: lightboxState.scale,
    localX: (midpoint.x - base.x - lightboxState.x) / lightboxState.scale,
    localY: (midpoint.y - base.y - lightboxState.y) / lightboxState.scale,
  };
  lightboxDrag = null;
}

function lightboxSourceFor(img) {
  const source = img.dataset.lazySrc || img.getAttribute('src') || img.currentSrc || '';
  if (source) return source;
  const srcset = img.dataset.lazySrcset || img.getAttribute('srcset') || '';
  return srcset.split(',')[0]?.trim().split(/\s+/)[0] || '';
}

function isLightboxImage(img) {
  if (!(img instanceof HTMLImageElement)) return false;
  if (!img.matches(LIGHTBOX_SELECTOR)) return false;
  if (img.closest('[data-no-zoom],.author-avatar,.article-tags,.post-nav,.comments-section')) return false;
  if (img.hasAttribute('data-no-lazy')) return false;
  const rect = img.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0 && Math.max(rect.width, rect.height) < 48) return false;
  return Boolean(lightboxSourceFor(img));
}

function ensureImageLightbox() {
  if (lightbox) return;
  lightbox = document.createElement('div');
  lightbox.className = 'lightbox';
  lightbox.hidden = true;
  lightbox.setAttribute('role', 'dialog');
  lightbox.setAttribute('aria-modal', 'true');
  lightbox.setAttribute('aria-label', '图片预览');
  lightbox.setAttribute('aria-hidden', 'true');
  lightboxCloseButton = document.createElement('button');
  lightboxCloseButton.className = 'lightbox-close';
  lightboxCloseButton.type = 'button';
  lightboxCloseButton.setAttribute('aria-label', '关闭图片预览');
  lightboxCloseButton.setAttribute('title', '关闭');
  lightboxCloseButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  lightboxStage = document.createElement('div');
  lightboxStage.className = 'lightbox-stage';
  lightboxImage = document.createElement('img');
  lightboxImage.className = 'lightbox-image';
  lightboxImage.alt = '';
  lightboxImage.draggable = false;
  lightboxImage.setAttribute('data-no-lazy', '');
  lightboxImage.setAttribute('data-no-swup', '');
  lightboxStage.append(lightboxImage);
  lightbox.append(lightboxCloseButton, lightboxStage);
  body.append(lightbox);

  lightboxStage.addEventListener('pointerdown', event => {
    if (!lightbox?.classList.contains('is-open')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    lightboxPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try { lightboxStage.setPointerCapture(event.pointerId); } catch {}
    lightbox.classList.add('is-interacting');
    if (lightboxPointers.size === 1) {
      if (lightboxState.scale > 1) {
        lightboxDrag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: lightboxState.x, y: lightboxState.y };
      }
    } else if (lightboxPointers.size === 2) {
      beginLightboxPinch();
      lightboxSuppressClickUntil = Date.now() + 400;
    }
  });

  lightboxStage.addEventListener('pointermove', event => {
    if (!lightboxPointers.has(event.pointerId)) return;
    lightboxPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (lightboxPointers.size >= 2 && lightboxPinch) {
      const [first, second] = [...lightboxPointers.values()];
      const base = lightboxBaseCenter();
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const distance = Math.hypot(second.x - first.x, second.y - first.y) || 1;
      const scale = clampLightboxScale(lightboxPinch.scale * distance / lightboxPinch.distance);
      lightboxState.scale = scale;
      lightboxState.x = midpoint.x - base.x - scale * lightboxPinch.localX;
      lightboxState.y = midpoint.y - base.y - scale * lightboxPinch.localY;
      clampLightboxPan();
      applyLightboxTransform();
      lightboxSuppressClickUntil = Date.now() + 400;
      return;
    }
    if (!lightboxDrag || lightboxDrag.id !== event.pointerId || lightboxState.scale <= 1) return;
    const dx = event.clientX - lightboxDrag.startX;
    const dy = event.clientY - lightboxDrag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 2) lightboxSuppressClickUntil = Date.now() + 180;
    lightboxState.x = lightboxDrag.x + dx;
    lightboxState.y = lightboxDrag.y + dy;
    clampLightboxPan();
    applyLightboxTransform();
  });

  const endPointer = event => {
    if (!lightboxPointers.has(event.pointerId)) return;
    lightboxPointers.delete(event.pointerId);
    if (lightboxPointers.size >= 2) {
      beginLightboxPinch();
    } else if (lightboxPointers.size === 1) {
      lightboxPinch = null;
      const [id, point] = [...lightboxPointers.entries()][0];
      lightboxDrag = lightboxState.scale > 1
        ? { id, startX: point.x, startY: point.y, x: lightboxState.x, y: lightboxState.y }
        : null;
    } else {
      lightboxPinch = null;
      lightboxDrag = null;
      lightbox.classList.remove('is-interacting');
    }
  };
  lightboxStage.addEventListener('pointerup', endPointer);
  lightboxStage.addEventListener('pointercancel', endPointer);

  lightboxStage.addEventListener('wheel', event => {
    if (!lightbox?.classList.contains('is-open')) return;
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 28 : event.deltaY;
    const factor = Math.min(1.5, Math.max(0.67, Math.exp(-delta * 0.0012)));
    zoomLightboxAt(event.clientX, event.clientY, lightboxState.scale * factor);
  }, { passive: false });

  window.addEventListener('resize', () => {
    if (!lightbox || lightbox.hidden) return;
    clampLightboxPan();
    applyLightboxTransform();
  }, { passive: true });
}

function openImageLightbox(img) {
  ensureImageLightbox();
  const source = lightboxSourceFor(img);
  if (!source) return;
  clearTimeout(lightboxCloseTimer);
  lightboxTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  resetLightboxState();
  lightboxImage.classList.remove('is-ready');
  lightboxImage.alt = img.alt || img.getAttribute('alt') || '';
  const showReady = () => {
    if (lightboxImage.getAttribute('src') !== source) return;
    lightboxImage.classList.add('is-ready');
  };
  lightboxImage.onload = showReady;
  lightboxImage.src = source;
  if (lightboxImage.complete && lightboxImage.naturalWidth > 0) showReady();
  lightbox.hidden = false;
  lightbox.setAttribute('aria-hidden', 'false');
  root.classList.add('lightbox-open');
  void lightbox.offsetWidth;
  lightbox.classList.add('is-open');
  lightboxCloseButton.focus({ preventScroll: true });
}

function closeImageLightbox(immediate = false) {
  if (!lightbox || lightbox.hidden) return;
  clearTimeout(lightboxCloseTimer);
  lightboxPointers.clear();
  lightboxPinch = null;
  lightboxDrag = null;
  root.classList.remove('lightbox-open');
  lightbox.classList.remove('is-open', 'is-interacting', 'is-zoomed');
  const finish = () => {
    if (!lightbox || lightbox.classList.contains('is-open')) return;
    lightbox.hidden = true;
    lightbox.setAttribute('aria-hidden', 'true');
    lightboxImage.classList.remove('is-ready');
    lightboxImage.removeAttribute('src');
    lightboxTrigger?.focus?.({ preventScroll: true });
    lightboxTrigger = null;
  };
  if (immediate || reducedMotion.matches) finish();
  else lightboxCloseTimer = window.setTimeout(finish, 220);
}

function initializeImageLightbox() {
  ensureImageLightbox();
  document.addEventListener('click', event => {
    if (lightbox && !lightbox.hidden) {
      if (event.target.closest('.lightbox-close')) {
        event.preventDefault();
        closeImageLightbox();
        return;
      }
      if (Date.now() < lightboxSuppressClickUntil) {
        event.preventDefault();
        return;
      }
      if (!event.target.closest('.lightbox-image')) {
        event.preventDefault();
        closeImageLightbox();
      }
      return;
    }
    const img = event.target.closest(LIGHTBOX_SELECTOR);
    if (!img || !isLightboxImage(img)) return;
    event.preventDefault();
    openImageLightbox(img);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && lightbox && !lightbox.hidden) {
      event.preventDefault();
      closeImageLightbox();
    }
  });
}

function openSearchWidget() {
  const searchWidget = window.SearchWidget;
  if (!searchWidget || typeof searchWidget.open !== 'function') {
    showToast('搜索组件暂不可用，请先安装并启用搜索组件插件');
    return;
  }
  searchWidget.open({});
}

function initializeLatestCommentPreviews() {
  document.querySelectorAll('.latest-text').forEach(el => {
    if (el.dataset.commentPreviewReady === 'true') return;
    const raw = el.textContent || '';
    if (!/<\/?[a-z][^>]*>|&[a-z#0-9]+;/i.test(raw)) {
      el.dataset.commentPreviewReady = 'true';
      return;
    }
    try {
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      const text = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
      el.textContent = text || '查看评论';
    } catch {
      el.textContent = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || '查看评论';
    }
    el.dataset.commentPreviewReady = 'true';
  });
}

function userProfilePath(data) {
  const profile = data?.user ?? data;
  const username = profile?.metadata?.name ?? profile?.name ?? '';
  if (!username || username === 'anonymousUser') return '/uc';
  const permalink = profile?.status?.permalink;
  if (typeof permalink === 'string' && permalink.trim()) {
    try {
      const url = new URL(permalink, location.origin);
      if (url.origin === location.origin) return `${url.pathname}${url.search}${url.hash}`;
    } catch {}
  }
  return `/authors/${encodeURIComponent(username)}`;
}

function updateUserModuleUI(data) {
  const profile = data?.user ?? data;
  const username = profile?.metadata?.name ?? profile?.name ?? '';
  if (!profile || !username || username === 'anonymousUser') return;
  const avatar = String(profile.spec?.avatar ?? profile.avatar ?? '').trim();
  const displayName = String(profile.spec?.displayName ?? profile.displayName ?? username).trim() || username;
  const profilePath = userProfilePath(data);
  const roles = Array.isArray(data?.roles) ? data.roles : [];
  const canAccessConsole = roles.some(role => {
    const metadata = role?.metadata || {};
    const name = metadata.name || '';
    if (name === 'super-role') return true;
    const annotations = metadata.annotations || {};
    const disallow = String(annotations['rbac.authorization.halo.run/disallow-access-console'] || '').trim().toLowerCase() === 'true';
    return Boolean(name) && !disallow && !['guest', 'anonymous', 'authenticated'].includes(name);
  });
  document.querySelectorAll('[data-user-console]').forEach(item => { item.hidden = !canAccessConsole; });
  document.querySelectorAll('a[data-user-center], a[data-user-link]').forEach(link => {
    if (link.getAttribute('href') !== profilePath) link.setAttribute('href', profilePath);
  });
  document.querySelectorAll('[data-user-link]').forEach(link => {
    const label = `${displayName} · 账户菜单`;
    link.setAttribute('aria-label', `${displayName}的账户菜单`);
    link.title = label;
  });
  document.querySelectorAll('[data-user-avatar]').forEach(host => {
    host.classList.toggle('has-image', Boolean(avatar));
    let img = host.querySelector('img');
    if (!avatar) {
      img?.remove();
      return;
    }
    if (!img) {
      img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        img.remove();
        host.classList.remove('has-image');
      }, { once: true });
      host.append(img);
    }
    if (img.getAttribute('src') !== avatar) img.src = avatar;
  });
  document.querySelectorAll('[data-user-name]').forEach(node => { node.textContent = displayName; });
}

function fetchCurrentUserDetail(force = false) {
  if (!force && currentUserDetail) return Promise.resolve(currentUserDetail);
  if (userModuleRequest && !force) return userModuleRequest;
  const request = fetch('/apis/uc.api.halo.run/v1alpha1/users/-', {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  }).then(response => response.ok ? response.json() : null).then(data => {
    const profile = data?.user ?? data;
    const username = profile?.metadata?.name ?? profile?.name ?? '';
    if (!profile || !username || username === 'anonymousUser') return null;
    currentUserDetail = data;
    updateUserModuleUI(data);
    return data;
  }).catch(() => null).finally(() => {
    if (userModuleRequest === request) userModuleRequest = null;
  });
  userModuleRequest = request;
  return request;
}

function setCurrentUserDetail(data) {
  if (!data?.user) return;
  currentUserDetail = data;
  updateUserModuleUI(data);
}

function initializeUserModule() {
  if (!document.querySelector('[data-user-link],[data-user-avatar],[data-user-name]')) return;
  fetchCurrentUserDetail();
}

function isAuthFlowPath(pathname) {
  return /^\/(?:login|signup|password-reset|challenges|complete-profile|switch-user|setup)(?:\/|$)/i.test(pathname);
}

function ensureLoginModal() {
  if (loginModal) return loginModal;
  const overlay = document.createElement('div');
  overlay.className = 'login-modal';
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="login-modal-backdrop" data-login-modal-close></div>
    <div class="login-modal-dialog" role="dialog" aria-modal="true" aria-label="登录">
      <button class="login-modal-close" type="button" aria-label="关闭登录弹窗" data-login-modal-close>
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <iframe class="login-modal-frame" title="登录" data-login-modal-frame></iframe>
    </div>`;
  overlay.addEventListener('click', event => {
    if (event.target.closest('[data-login-modal-close]')) closeLoginModal();
  });
  const frame = overlay.querySelector('[data-login-modal-frame]');
  let frameObserver = null;
  frame.addEventListener('load', () => {
    frameObserver?.disconnect();
    frameObserver = null;
    if (overlay.hidden || !frame.contentWindow) return;
    let doc;
    let pathname;
    try {
      doc = frame.contentDocument;
      pathname = frame.contentWindow.location.pathname;
    } catch {
      return;
    }
    if (!doc || pathname === 'blank') return;
    if (!isAuthFlowPath(pathname)) {
      closeLoginModal();
      window.setTimeout(() => location.reload(), 120);
      return;
    }
    const content = doc.querySelector('.tinye-auth-wrapper') || doc.body;
    const resize = () => {
      try {
        const contentHeight = content ? content.getBoundingClientRect().height : doc.body.scrollHeight;
        const height = Math.min(Math.max(Math.ceil(contentHeight), 360), window.innerHeight - 48);
        frame.style.height = `${height}px`;
      } catch {}
    };
    resize();
    if (typeof ResizeObserver !== 'undefined' && content) {
      frameObserver = new ResizeObserver(resize);
      frameObserver.observe(content);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && loginModal && !loginModal.hidden) {
      event.preventDefault();
      closeLoginModal();
    }
  });
  document.body.append(overlay);
  loginModal = overlay;
  return overlay;
}

function openLoginModal(trigger) {
  const overlay = ensureLoginModal();
  loginModalTrigger = trigger || null;
  if (loginModalCloseTimer) {
    window.clearTimeout(loginModalCloseTimer);
    loginModalCloseTimer = null;
  }
  overlay.hidden = false;
  document.documentElement.classList.add('login-modal-open');
  requestAnimationFrame(() => overlay.classList.add('is-open'));
  const frame = overlay.querySelector('[data-login-modal-frame]');
  if (frame) {
    frame.style.height = '';
    frame.src = '/login?embed=1';
  }
  overlay.querySelector('.login-modal-close')?.focus({ preventScroll: true });
}

function closeLoginModal() {
  if (!loginModal || loginModal.hidden) return;
  loginModal.classList.remove('is-open');
  document.documentElement.classList.remove('login-modal-open');
  const trigger = loginModalTrigger;
  loginModalTrigger = null;
  loginModalCloseTimer = window.setTimeout(() => {
    if (!loginModal || loginModal.classList.contains('is-open')) return;
    loginModal.hidden = true;
    const frame = loginModal.querySelector('[data-login-modal-frame]');
    if (frame) frame.src = 'about:blank';
    trigger?.focus?.({ preventScroll: true });
  }, 200);
}

function ensureLogoutConfirmModal() {
  if (logoutConfirmModal) return logoutConfirmModal;
  const overlay = document.createElement('div');
  overlay.className = 'login-modal logout-confirm-modal';
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="login-modal-backdrop" data-logout-confirm-close></div>
    <div class="login-modal-dialog logout-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="logout-confirm-title" aria-describedby="logout-confirm-desc">
      <h2 class="logout-confirm-title" id="logout-confirm-title">确认退出登录？</h2>
      <p class="logout-confirm-desc" id="logout-confirm-desc">退出后需要重新登录才能使用账户相关功能。</p>
      <div class="logout-confirm-actions">
        <button class="logout-confirm-button logout-confirm-cancel" type="button" data-logout-confirm-close>取消</button>
        <button class="logout-confirm-button logout-confirm-submit" type="button" data-logout-confirm-submit>退出登录</button>
      </div>
    </div>`;
  overlay.addEventListener('click', event => {
    if (event.target.closest('[data-logout-confirm-submit]')) {
      const trigger = logoutConfirmTrigger;
      closeLogoutConfirm(false);
      logoutAndReturn(trigger);
      return;
    }
    if (event.target.closest('[data-logout-confirm-close]')) closeLogoutConfirm();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !logoutConfirmModal || logoutConfirmModal.hidden) return;
    event.preventDefault();
    closeLogoutConfirm();
  });
  document.body.append(overlay);
  logoutConfirmModal = overlay;
  return overlay;
}

function openLogoutConfirm(trigger) {
  const overlay = ensureLogoutConfirmModal();
  logoutConfirmTrigger = trigger || null;
  if (logoutConfirmCloseTimer) {
    window.clearTimeout(logoutConfirmCloseTimer);
    logoutConfirmCloseTimer = null;
  }
  if (trigger?.closest('.mobile-menu')) setMobileDrawer(false);
  else closeMobileUserMenu();
  overlay.hidden = false;
  root.classList.add('login-modal-open');
  requestAnimationFrame(() => overlay.classList.add('is-open'));
  overlay.querySelector('[data-logout-confirm-close]')?.focus({ preventScroll: true });
}

function closeLogoutConfirm(restoreFocus = true) {
  if (!logoutConfirmModal || logoutConfirmModal.hidden) return;
  logoutConfirmModal.classList.remove('is-open');
  if (!loginModal || loginModal.hidden) root.classList.remove('login-modal-open');
  const trigger = logoutConfirmTrigger;
  logoutConfirmTrigger = null;
  logoutConfirmCloseTimer = window.setTimeout(() => {
    if (!logoutConfirmModal || logoutConfirmModal.classList.contains('is-open')) return;
    logoutConfirmModal.hidden = true;
    if (restoreFocus) trigger?.focus?.({ preventScroll: true });
  }, 200);
}

async function logoutAndReturn(trigger) {
  if (logoutInProgress) return;
  logoutInProgress = true;
  try {
    let token = document.querySelector('meta[name="csrf-token"]')?.content?.trim() || '';
    if (!token) {
      const page = await fetch('/logout', { credentials: 'same-origin' });
      if (page.ok) {
        const doc = new DOMParser().parseFromString(await page.text(), 'text/html');
        token = doc.querySelector('input[name="_csrf"]')?.value || '';
      }
    }
    if (!token) throw new Error('missing csrf token');
    const response = await fetch('/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: new URLSearchParams({ _csrf: token }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    let target = location.pathname + location.search + location.hash;
    if (isGatewayPageUrl(target)) {
      target = '/';
    } else {
      try {
        const check = await fetch(target, {
          credentials: 'same-origin',
          redirect: 'manual',
          cache: 'no-store',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (check.type === 'opaqueredirect' || check.status === 0 || check.status === 401 || check.status === 403 || check.status >= 400) {
          target = '/';
        }
      } catch {
        target = '/';
      }
    }
    location.assign(target);
  } catch {
    logoutInProgress = false;
    const fallback = trigger?.getAttribute('href');
    if (fallback) location.assign(fallback);
  }
}

function initializePage(isNavigation = false) {
  pageAbort?.abort(); pageAbort = new AbortController();
  const progress = document.getElementById('reading-progress'); if (progress) { progress.hidden = true; progress.style.width = '0'; }
  initializeHeroTypewriter(pageAbort.signal);
  repairProjectTables();
  enhanceProjectDetail();
  initializeLatestCommentPreviews();
  initializeUserModule();
  initializeProfilePage({ signal: pageAbort.signal, getCurrentUser: () => fetchCurrentUserDetail(), updateCurrentUser: setCurrentUserDetail, showToast });
  enhanceArticle(pageAbort.signal);
  initializeGithubCalendar(pageAbort.signal);
  initializeApplicationForm();
  setupLazyImages(pageAbort.signal);
  initializeCommentScripts(document.getElementById('swup'), isNavigation);
  initializeCommentEnhancement(pageAbort.signal);
  syncActiveNavigation(); hideUnavailablePluginLinks(); updateThemeButtons();
  if (isNavigation && root.classList.contains('swup-native')) navIndicatorPending = true;
  else { navIndicatorPending = false; refreshNavIndicator(); }
  document.dispatchEvent(new CustomEvent('tinye:page:view', { detail: { page: document.getElementById('swup')?.dataset.page, navigation: isNavigation } }));
}

function clearSharedTitle() {
  root.classList.remove('is-post-transition');
  if (sharedTitleLink) {
    sharedTitleLink.style.viewTransitionName = '';
    if (sharedTitleOriginalStyle) {
      sharedTitleLink.style.display = sharedTitleOriginalStyle.display;
      sharedTitleLink.style.verticalAlign = sharedTitleOriginalStyle.verticalAlign;
      sharedTitleOriginalStyle = null;
    }
    sharedTitleLink = null;
  }
  clearTimeout(sharedTitleTimer);
}

function captureSharedTitle(link, sourceLink = link) {
  clearSharedTitle();
  sharedTitle = null;
  if (body.dataset.titleTransition !== 'true' || reducedMotion.matches || !sameOrigin(sourceLink.href)) return;
  const rect = link.getBoundingClientRect(); const style = getComputedStyle(link);
  sharedTitle = { text: link.textContent, rect, font: style.font, color: style.color, letterSpacing: style.letterSpacing };
  if (supportsViewTransition && swup?.options.native) {
    if (style.display === 'inline') {
      sharedTitleOriginalStyle = { display: link.style.display, verticalAlign: link.style.verticalAlign };
      link.style.display = 'inline-block';
      link.style.verticalAlign = 'top';
    }
    sharedTitleLink = link;
    link.style.viewTransitionName = 'post-title';
  }
}

function articleLandingTop() {
  const base = innerWidth <= 600 ? 68 : 76;
  const lockedTop = getNavMorphLandingTop?.();
  return Math.max(base, lockedTop == null ? 0 : Math.ceil(lockedTop));
}

function scrollToArticleLanding() {
  const target = document.querySelector('.article-title-text');
  if (!target) return false;
  const docTop = target.getBoundingClientRect().top + scrollY;
  window.scrollTo({ top: Math.max(0, docTop - articleLandingTop()), left: 0, behavior: 'auto' });
  articleLandingActive = true;
  return true;
}

function settleArticleToTop() {
  if (!articleLandingActive) return null;
  articleLandingActive = false;
  if (settleNavMorphAfterSharedTitle) return settleNavMorphAfterSharedTitle();
  if (reducedMotion.matches || scrollY <= 0) return null;
  window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  return null;
}

function scheduleArticleReveal() {
  root.classList.add('article-entering', 'article-revealing');
  clearTimeout(articleRevealTimer);
  articleRevealTimer = window.setTimeout(() => root.classList.remove('article-entering', 'article-revealing'), 820);
}

function finishSharedTitle() {
  const state = sharedTitle; const target = document.querySelector('.article-title-text');
  if (!state || !target) { clearSharedTitle(); sharedTitle = null; root.classList.remove('article-entering', 'article-revealing'); return; }
  if (supportsViewTransition && swup?.options.native) {
    root.classList.add('article-entering');
    root.classList.remove('article-revealing');
    clearTimeout(sharedTitleTimer);
    sharedTitleTimer = window.setTimeout(completeSharedTitle, 2500);
    return;
  }
  sharedTitle = null;
  clearSharedTitle();
  const targetRect = target.getBoundingClientRect();
  const clone = document.createElement('div');
  clone.textContent = state.text;
  Object.assign(clone.style, { position: 'fixed', left: `${state.rect.left}px`, top: `${state.rect.top}px`, width: `${state.rect.width}px`, margin: '0', font: state.font, color: state.color, letterSpacing: state.letterSpacing, zIndex: '200', pointerEvents: 'none', transformOrigin: 'top left', lineHeight: '1.4' });
  target.style.opacity = '0'; body.append(clone);
  const dx = targetRect.left - state.rect.left, dy = targetRect.top - state.rect.top, scale = targetRect.width / Math.max(1, state.rect.width);
  const animation = clone.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx}px,${dy}px) scale(${scale})` }], { duration: 680, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
  sharedTitleFallbackPromise = animation.finished.catch(() => {}).finally(() => { clone.remove(); target.style.opacity = ''; scheduleArticleReveal(); settleArticleToTop(); });
}

function completeSharedTitle() {
  const nativeMorph = Boolean(sharedTitle) && root.classList.contains('is-post-transition');
  const fallbackPromise = sharedTitleFallbackPromise;
  sharedTitleFallbackPromise = null;
  const target = document.querySelector('.article-title-text');
  clearSharedTitle();
  sharedTitle = null;
  if (!nativeMorph || !target) return fallbackPromise;
  scheduleArticleReveal();
  return settleArticleToTop() || fallbackPromise;
}

function cancelSharedTitle() {
  clearSharedTitle();
  sharedTitle = null;
  articleLandingActive = false;
  clearTimeout(articleRevealTimer);
  root.classList.remove('article-entering', 'article-revealing');
}

function applyLinkGroupFilter(container, group, href) {
  const groups = container.querySelector('[data-link-groups]');
  const activeButton = container.querySelector('[data-link-group-filter].is-active');
  if ((activeButton?.dataset.linkGroupFilter || '') === group) return;
  const fromHeight = groups ? groups.getBoundingClientRect().height : 0;
  createLinkCrossfade(container, groups, fromHeight);
  container.classList.toggle('is-filtered', Boolean(group));
  container.querySelectorAll('[data-link-group-filter]').forEach(button => {
    button.classList.toggle('is-active', (button.dataset.linkGroupFilter || '') === group);
  });
  let visible = 0;
  container.querySelectorAll('[data-link-group]').forEach(section => {
    const show = !group || section.dataset.linkGroup === group;
    section.hidden = !show;
    if (show) visible += 1;
  });
  const empty = container.querySelector('[data-link-empty]');
  if (empty) empty.hidden = visible > 0;
  if (groups) {
    const toHeight = groups.getBoundingClientRect().height;
    animateHeight(groups, fromHeight, toHeight);
    animateContentIn([...groups.querySelectorAll('[data-link-group]')].filter(section => !section.hidden), { y: 12, duration: 420, stagger: 70, maxDelay: 140 });
  }
  if (empty && !empty.hidden) animateContentIn([empty], { y: 6, duration: 280 });
  if (!href) return;
  try {
    const next = new URL(href, location.href);
    const url = next.pathname + next.search;
    const state = { ...(history.state || {}), url };
    history.replaceState(state, '', href);
  } catch {}
}

function archiveGroupKey(node) {
  return String(node.dataset.archiveYear || node.querySelector('.archive-year')?.textContent || '').trim();
}

function archiveMonthKey(node) {
  return String(node.dataset.archiveMonth || node.querySelector('.archive-month-num')?.textContent || '').trim();
}

function mergeArchiveTimeline(list, incoming) {
  const added = [];
  incoming.forEach(source => {
    const node = document.importNode(source, true);
    if (!node.matches('.archive-group')) {
      list.append(node);
      added.push(node);
      return;
    }
    const year = archiveGroupKey(node);
    const existingYear = year
      ? [...list.children].find(item => item.matches('.archive-group') && archiveGroupKey(item) === year)
      : null;
    if (!existingYear) {
      list.append(node);
      added.push(node);
      return;
    }
    const months = existingYear.querySelector('.archive-months');
    if (!months) return;
    node.querySelectorAll(':scope > .archive-months > .archive-month-group').forEach(monthNode => {
      const month = archiveMonthKey(monthNode);
      const existingMonth = month
        ? [...months.children].find(item => item.matches('.archive-month-group') && archiveMonthKey(item) === month)
        : null;
      if (!existingMonth) {
        const monthClone = document.importNode(monthNode, true);
        months.append(monthClone);
        added.push(monthClone);
        return;
      }
      const posts = existingMonth.querySelector('.archive-month-posts');
      const incomingPosts = monthNode.querySelector('.archive-month-posts');
      if (!posts || !incomingPosts) return;
      [...incomingPosts.children].forEach(post => {
        const postClone = document.importNode(post, true);
        posts.append(postClone);
        added.push(postClone);
      });
    });
  });
  return added;
}

async function loadMore(button) {
  if (button.disabled) return;
  const nextUrl = button.dataset.nextUrl || button.href;
  const list = document.querySelector('[data-post-list]');
  if (!list || !nextUrl) return;
  button.disabled = true; const original = button.textContent; button.textContent = '正在加载…';
  const status = document.querySelector('[data-load-status]'); if (status) status.textContent = '';
  try {
    const response = await fetch(nextUrl, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text(); const doc = new DOMParser().parseFromString(html, 'text/html');
    const incomingDocList = doc.querySelector('[data-post-list]');
    const incoming = [...(incomingDocList?.children || [])];
    if (!incoming.length) throw new Error('empty page');
    const shell = postListShell(list);
    const beforeHeight = shell.getBoundingClientRect().height;
    const added = incomingDocList?.classList.contains('archive-timeline')
      ? mergeArchiveTimeline(list, incoming)
      : incoming.map(item => { const node = document.importNode(item, true); list.append(node); return node; });
    if (!added.length) throw new Error('empty page');
    const visibleAdded = added;
    added.forEach(post => { post.hidden = false; });
    observeLazyImages(added, pageAbort.signal);
    const empty = shell.querySelector('[data-post-empty]');
    if (empty && visibleAdded.length) empty.hidden = true;
    const afterHeight = shell.getBoundingClientRect().height;
    animateHeight(shell, beforeHeight, afterHeight, { duration: 520 });
    animateContentIn(visibleAdded, { y: 14, duration: 420, stagger: 50, maxDelay: 180 });
    const next = doc.querySelector('[data-load-more]');
    if (next?.dataset.nextUrl) { button.dataset.nextUrl = next.dataset.nextUrl; button.href = next.href; button.disabled = false; button.textContent = original; }
    else { button.remove(); if (status) status.textContent = '已显示全部文章'; }
    document.dispatchEvent(new CustomEvent('tinye:content:appended', { detail: { count: incoming.length } }));
  } catch {
    button.disabled = false; button.textContent = original;
    if (status) status.innerHTML = '加载失败，请稍后重试。';
  }
}

function showPageLoader() {
  const loader = document.getElementById('page-loading');
  if (!loader) return;
  loader.hidden = false;
  loader.setAttribute('aria-hidden', 'false');
  void loader.offsetWidth;
  loader.classList.add('is-visible');
}

function hidePageLoaderInstant() {
  const loader = document.getElementById('page-loading');
  if (!loader) return;
  loader.hidden = true;
  loader.classList.remove('is-visible');
  loader.setAttribute('aria-hidden', 'true');
}

function cleanupPageLoader() {
  const loader = document.getElementById('page-loading');
  if (loader) {
    loader.hidden = false;
    loader.classList.remove('is-visible');
    loader.setAttribute('aria-hidden', 'true');
  }
  root.classList.remove('is-slow-loading');
  loaderVisit = null;
  loaderUsesNativeTransition = false;
}

async function waitForSlowPage(visit) {
  for (let attempt = 0; attempt < 4 && !pageLoads.has(visit); attempt += 1) await Promise.resolve();
  const request = pageLoads.get(visit);
  if (!request) return;
  let settled = false;
  const outcome = request.then(() => { settled = true; return 'ok'; }, () => { settled = true; return 'error'; });
  const first = await Promise.race([outcome, new Promise(resolve => setTimeout(() => resolve('slow'), PAGE_LOADER_DELAY))]);
  if (first !== 'slow' || settled || visit.done || visit.ignored || !swup || swup.visit !== visit) return;
  loaderVisit = visit;
  loaderUsesNativeTransition = Boolean(swup.options.native && supportsViewTransition && visit.animation?.animate !== false);
  root.classList.add('is-slow-loading');
  showPageLoader();
  const shownAt = performance.now();
  const result = await outcome;
  const remaining = PAGE_LOADER_MIN_VISIBLE - (performance.now() - shownAt);
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
  if (!swup || swup.visit !== visit || visit.done || visit.ignored) return;
  if (result === 'error') cleanupPageLoader();
}

function isDirectResourceUrl(url) {
  try {
    const path = new URL(url, location.href).pathname;
    if (/\.(?:xml|rss|atom|json|txt|pdf|zip|gz|7z|rar|png|jpe?g|gif|webp|svg|ico|css|js|mjs|woff2?|ttf|otf|eot|mp3|mp4|webm|mov)\/?$/i.test(path)) return true;
    return /(?:^|\/)(?:rss|feed|atom|sitemap)(?:\.[a-z0-9]+)?\/?$/i.test(path);
  } catch {
    return false;
  }
}

function isGatewayPageUrl(url) {
  try {
    const path = new URL(url, location.href).pathname;
    return /^\/(?:login|logout|signup|register|setup|uc|console|password-reset|complete-profile|challenges|oauth2)(?:\/|$)/i.test(path);
  } catch {
    return false;
  }
}

function lockPageScroll() {
  if (pageScrollLocked) return;
  pageScrollLocked = true;
  root.classList.add('is-transition-scroll-locked');
  window.addEventListener('wheel', preventLockedScroll, { passive: false });
  window.addEventListener('touchmove', preventLockedScroll, { passive: false });
  window.addEventListener('keydown', preventLockedScrollKey, { passive: false });
}

function unlockPageScroll() {
  if (!pageScrollLocked) return;
  pageScrollLocked = false;
  root.classList.remove('is-transition-scroll-locked');
  window.removeEventListener('wheel', preventLockedScroll);
  window.removeEventListener('touchmove', preventLockedScroll);
  window.removeEventListener('keydown', preventLockedScrollKey);
}

function preventLockedScroll(event) {
  if (!pageScrollLocked) return;
  event.preventDefault();
}

function preventLockedScrollKey(event) {
  if (!pageScrollLocked || event.defaultPrevented) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (SCROLL_LOCK_KEYS.has(event.key)) event.preventDefault();
}

function syncNavTransitionLayer() {
  if (navTransitionLayer) navTransitionLayer.style.viewTransitionName = '';
  navTransitionLayer = null;
  if (!supportsViewTransition || !swup?.options.native) return;
  const morph = document.querySelector('.navbar-morph');
  const header = document.querySelector('.site-header');
  const layer = morph?.classList.contains('is-active') ? morph : header;
  if (!layer) return;
  layer.style.viewTransitionName = 'tinye-nav';
  navTransitionLayer = layer;
}

function clearNavTransitionLayer() {
  if (navTransitionLayer) navTransitionLayer.style.viewTransitionName = '';
  navTransitionLayer = null;
}

function initializeSwup() {
  if (body.dataset.swupEnabled !== 'true') return;
  swup = new Swup({
    containers: ['#swup'],
    native: supportsViewTransition && !reducedMotion.matches,
    animationSelector: false,
    ignoreVisit: (url, { el } = {}) => Boolean(el?.closest('[data-no-swup]')) || isDirectResourceUrl(url) || isGatewayPageUrl(url),
    plugins: [new SwupHeadPlugin({ persistAssets: true, awaitAssets: true })],
  });
  window.tinyeSwup = swup;
  swup.hooks.replace('page:load', (visit, args, defaultHandler) => {
    const request = defaultHandler(visit, args);
    pageLoads.set(visit, request);
    return request;
  });
  swup.hooks.before('content:replace', visit => {
    if (!visit.animation?.native || visit.to.hash || sharedTitle) return;
    const previousBehavior = root.style.scrollBehavior;
    root.classList.add('is-instant-scroll');
    root.style.scrollBehavior = 'auto';
    try {
      try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
      catch { window.scrollTo(0, 0); }
    }
    finally {
      root.style.scrollBehavior = previousBehavior;
      root.classList.remove('is-instant-scroll');
    }
  });
  swup.hooks.on('content:replace', () => {
    if (sharedTitle && supportsViewTransition && swup?.options.native) {
      root.classList.add('is-post-transition');
    }
  });
  swup.hooks.replace('content:scroll', (visit, args, defaultHandler) => {
    const previousBehavior = root.style.scrollBehavior;
    root.classList.add('is-instant-scroll');
    root.style.scrollBehavior = 'auto';
    try {
      if (sharedTitle && !visit.to.hash && scrollToArticleLanding()) {
        syncNavTransitionLayer();
        return true;
      }
      articleLandingActive = false;
      const result = defaultHandler(visit, args);
      if (!isNavMorphNavigationLocked?.()) refreshNavMorph?.();
      syncNavTransitionLayer();
      return result;
    }
    finally {
      root.style.scrollBehavior = previousBehavior;
      root.classList.remove('is-instant-scroll');
    }
  });
  swup.hooks.before('visit:transition', async visit => {
    await waitForSlowPage(visit);
    if (visit.animation?.native && visit.animation?.animate !== false && !visit.to.hash) {
      syncNavTransitionLayer();
    }
  });
  swup.hooks.on('page:view', () => {
    if (loaderVisit && loaderUsesNativeTransition) hidePageLoaderInstant();
    initializePage(true);
    finishSharedTitle();
  });
  swup.hooks.on('visit:end', () => {
    root.classList.remove('is-swup-navigating');
    const sharedSettle = completeSharedTitle();
    cleanupPageLoader();
    if (navIndicatorPending) { navIndicatorPending = false; refreshNavIndicator(); }
    clearNavTransitionLayer();
    const navLocked = isNavMorphNavigationLocked?.();
    const navigationSettle = sharedSettle || (navLocked ? finishNavMorphAfterNavigation?.() : null);
    if (navigationSettle && typeof navigationSettle.then === 'function') {
      navigationSettle.then(unlockPageScroll, unlockPageScroll);
    } else {
      unlockPageScroll();
    }
  });
  swup.hooks.on('visit:fail', () => { root.classList.remove('is-swup-navigating'); cancelSharedTitle(); cleanupPageLoader(); clearNavTransitionLayer(); refreshNavMorph?.(); unlockPageScroll(); });
  swup.hooks.on('visit:abort', () => { root.classList.remove('is-swup-navigating'); cancelSharedTitle(); cleanupPageLoader(); clearNavTransitionLayer(); refreshNavMorph?.(); unlockPageScroll(); });
  swup.hooks.on('visit:start', visit => { clearNavTransitionLayer(); root.classList.add('is-swup-navigating'); articleLandingActive = false; navIndicatorPending = false; closeImageLightbox(true); setMobileDrawer(false); closeNavSubmenus(); if (!visit.to.hash) { lockPageScroll(); if (sharedTitle) lockNavMorphForSharedTitle?.(); else lockNavMorphForNavigation?.(); } });
}

window.addEventListener('resize', () => refreshNavIndicator(false), { passive: true });
document.fonts?.ready.then(() => refreshNavIndicator(false));

if (body.dataset.preload === 'true') {
  const prefetched = new Set();
  document.addEventListener('pointerover', event => {
    const link = event.target.closest('a[href]');
    if (!link || !sameOrigin(link.href) || link.target || link.download || link.hasAttribute('data-no-swup') || link.matches('[data-login-mode="modal"]') || prefetched.has(link.href)) return;
    prefetched.add(link.href); const prefetch = document.createElement('link'); prefetch.rel = 'prefetch'; prefetch.href = link.href; document.head.append(prefetch);
  }, { passive: true });
}

document.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  let titleSource = event.target.closest('a[data-post-title]');
  let titleRef = titleSource;
  if (!titleSource) {
    titleSource = event.target.closest('a.post-cover, a.read-more')?.closest('.post')?.querySelector('a[data-post-title]');
    titleRef = titleSource;
  }
  if (!titleSource) {
    titleSource = event.target.closest('.latest-item a');
    titleRef = titleSource;
  }
  if (!titleSource) {
    const navLink = event.target.closest('.post-nav a');
    titleSource = navLink?.querySelector('strong');
    titleRef = navLink;
  }
  if (titleSource && titleRef) captureSharedTitle(titleSource, titleRef);
}, { capture: true });

document.addEventListener('click', event => {
  const logoutTrigger = event.target.closest('a[data-logout]');
  if (logoutTrigger) {
    event.preventDefault();
    openLogoutConfirm(logoutTrigger);
    return;
  }
  const loginTrigger = event.target.closest('[data-login-mode="modal"]');
  if (loginTrigger) {
    event.preventDefault();
    openLoginModal(loginTrigger);
    return;
  }
  const groupFilter = event.target.closest('[data-link-group-filter]');
  if (groupFilter) {
    const linksPage = groupFilter.closest('.links-body');
    if (linksPage) {
      event.preventDefault();
      applyLinkGroupFilter(linksPage, groupFilter.dataset.linkGroupFilter || '', groupFilter.getAttribute('href'));
      return;
    }
  }
  const more = event.target.closest('[data-load-more]'); if (more) { event.preventDefault(); loadMore(more); }
});

const ANNOUNCEMENT_ICONS = {
  megaphone: '<path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8"/><path d="M16.5 8a2.5 2.5 0 0 0 0-5C14 3 12 8 12 8"/>',
  sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.3-2 4.5-2 4.5s3.2-.5 4.5-2c.7-.8.7-2 0-2.8-.8-.7-2-.7-2.5.3Z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.9C13.5 4.5 17 3 21 3c0 4-1.5 7.5-5 10a22 22 0 0 1-4 2Z"/><path d="M9 12H4s.5-2.5 2-4c1.5-1.5 4-1 4-1"/><path d="M12 15v5s2.5-.5 4-2c1.5-1.5 1-4 1-4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.7-7.5 1.1-1.1a5.5 5.5 0 0 0 0-7.8Z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
  warning: '<path d="M10.3 3.7 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  'arrow-right': '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.3 2.3 4.7-4.7"/>'
};

function initializeAnnouncement() {
  if (initializeAnnouncement.ready) return;
  initializeAnnouncement.ready = true;
  const config = window.__TINYE_ANNOUNCEMENT__;
  if (!config) return;
  const title = String(config.title || '').trim();
  const content = String(config.content || '').trim();
  if (!title && !content) return;
  const buttons = (Array.isArray(config.buttons) ? config.buttons : [])
    .filter(item => item && (String(item.label || '').trim() || String(item.url || '').trim() || String(item.icon || '').trim()))
    .slice(0, 3);
  const frequency = config.frequency === 'duration' ? 'duration' : 'once';
  const parseDateTime = value => {
    const raw = String(value || '').trim();
    if (!raw) return null;
    const normalized = raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') : raw;
    const stamp = new Date(normalized).getTime();
    return Number.isFinite(stamp) ? stamp : null;
  };
  const now = Date.now();
  const startAt = parseDateTime(config.start);
  const endAt = parseDateTime(config.end);
  if (startAt !== null && now < startAt) return;
  if (endAt !== null && now > endAt) return;
  const signature = JSON.stringify([String(config.icon || ''), title, content, buttons, frequency, String(config.start || ''), String(config.end || '')]);
  let hash = 0;
  for (let i = 0; i < signature.length; i += 1) hash = ((hash << 5) - hash + signature.charCodeAt(i)) | 0;
  const storageKey = `tinye-announcement:${Math.abs(hash)}`;
  const readState = () => { try { return JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch { return null; } };
  const writeState = state => { try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {} };
  if (frequency === 'once') {
    const state = readState();
    if (state && state.dismissed) return;
  }
  const setVectorIcon = (element, value) => {
    const paths = ANNOUNCEMENT_ICONS[String(value || '').trim()];
    if (!paths) { element.hidden = true; return; }
    element.hidden = false;
    element.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  };
  const contrastInk = color => {
    const raw = color.replace('#', '');
    const hex = raw.length <= 4 ? raw.slice(0, 3).split('').map(char => char + char).join('') : raw.slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(hex)) return '#ffffff';
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return r * .299 + g * .587 + b * .114 > 165 ? '#0b1220' : '#ffffff';
  };
  const overlay = document.createElement('div');
  overlay.className = 'announcement-overlay';
  overlay.hidden = true;
  const modal = document.createElement('div');
  modal.className = 'announcement-modal';
  modal.tabIndex = -1;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'tinye-announcement-title');
  const closeButton = document.createElement('button');
  closeButton.className = 'announcement-close';
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', '关闭公告');
  closeButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const iconBox = document.createElement('div');
  iconBox.className = 'announcement-icon';
  iconBox.hidden = true;
  setVectorIcon(iconBox, config.icon);
  const heading = document.createElement('h2');
  heading.className = 'announcement-title';
  heading.id = 'tinye-announcement-title';
  heading.textContent = title;
  if (!title) heading.hidden = true;
  const contentBox = document.createElement('div');
  contentBox.className = 'announcement-content';
  contentBox.textContent = content;
  const actions = document.createElement('div');
  actions.className = 'announcement-actions';
  let closed = false;
  let keyHandler = null;
  const closeModal = (remember = true) => {
    if (closed) return;
    closed = true;
    overlay.classList.remove('is-open');
    document.documentElement.classList.remove('announcement-open');
    if (remember && frequency === 'once') writeState({ dismissed: true });
    document.removeEventListener('keydown', keyHandler);
    window.setTimeout(() => overlay.remove(), 240);
  };
  buttons.forEach(item => {
    const label = String(item.label || '').trim();
    const url = String(item.url || '').trim();
    const color = String(item.color || '').trim();
    const element = url ? document.createElement('a') : document.createElement('button');
    element.className = 'announcement-button';
    if (url) {
      element.href = url;
      if (item.target === '_blank') {
        element.target = '_blank';
        element.rel = 'noopener noreferrer';
      }
    } else {
      element.type = 'button';
    }
    if (/^#[0-9a-f]{3,8}$/i.test(color)) {
      element.style.setProperty('--announcement-btn-bg', color);
      element.style.setProperty('--announcement-btn-ink', contrastInk(color));
    }
    const icon = String(item.icon || '').trim();
    if (icon) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'announcement-button-icon';
      setVectorIcon(iconWrap, icon);
      element.append(iconWrap);
    }
    const text = document.createElement('span');
    text.textContent = label || '查看详情';
    element.append(text);
    element.addEventListener('click', () => closeModal());
    actions.append(element);
  });
  modal.append(closeButton, iconBox, heading, contentBox, actions);
  overlay.append(modal);
  closeButton.addEventListener('click', () => closeModal());
  overlay.addEventListener('click', event => { if (event.target === overlay) closeModal(); });
  keyHandler = event => {
    if (event.key === 'Escape') { closeModal(); return; }
    if (event.key !== 'Tab') return;
    const focusables = [...modal.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')];
    if (!focusables.length) { event.preventDefault(); modal.focus(); return; }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && (document.activeElement === modal || document.activeElement === first)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', keyHandler);
  document.body.append(overlay);
  window.setTimeout(() => {
    overlay.hidden = false;
    document.documentElement.classList.add('announcement-open');
    requestAnimationFrame(() => overlay.classList.add('is-open'));
    modal.focus({ preventScroll: true });
  }, 260);
}

initializeHeader();
initializeImageLightbox();
initializeNavMorph();
initializeSwup();
initializePage(false);
initializeAnnouncement();
