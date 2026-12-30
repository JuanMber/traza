// DOM of the "Amigos" sheet, rebuilt from the controller's state on every change.
import { colorOf, initials } from '../lib/friends.js';
import { el } from './dom.js';
import { PRIVACY_URL } from '../app-config.js';
import { isNativeApp } from '../platform.js';

// What stops the updates: a web page sleeps when hidden; the installed app only when it is closed.
const SHARE_LIMIT = isNativeApp()
  ? 'Sigue actualizándose con la pantalla apagada; al cerrar la app del todo, no.'
  : 'Con la app cerrada no se actualiza.';

const spacedCode = (code) => `${code.slice(0, 4)} ${code.slice(4)}`;

function header(title, onClose) {
  return el('header', { className: 'friends__head' }, [
    el('div', {}, [
      el('p', { className: 'eyebrow', text: 'Grupo privado' }),
      el('h2', { className: 'friends__title', text: title }),
    ]),
    el('button', { className: 'icon-button', type: 'button', 'aria-label': 'Cerrar', text: '×', onClick: onClose }),
  ]);
}

const note = (text, className = 'friends__note') => el('p', { className, text });
const action = (text, onClick, variant = 'primary', disabled = false) =>
  el('button', { className: `friends__button friends__button--${variant}`, type: 'button', text, onClick, disabled });

const privacyLink = () =>
  el('p', { className: 'friends__hint' }, [
    el('span', { text: 'Tu posición solo la ve tu grupo, y solo si la compartes. ' }),
    el('a', { href: PRIVACY_URL, target: '_blank', rel: 'noopener', text: 'Privacidad' }),
  ]);

/** Ways out, at the end of the sheet of anyone signed in. */
const accountFoot = (state, on, first = null) =>
  el('div', { className: 'friends__foot' }, [
    first,
    action('Cerrar sesión', on.signOut, 'link', state.busy),
    action('Borrar mi cuenta', on.askDelete, 'link', state.busy),
  ]);

function deleteView(state, on) {
  return [
    note('Se borran tu nombre, tu foto y tu posición de todos tus grupos, y tu cuenta en esta app. No se puede deshacer. Los grupos que has creado siguen para los demás.'),
    el('div', { className: 'friends__editor-actions' }, [
      action('Cancelar', on.cancelDelete, 'ghost', state.busy),
      action('Borrar mi cuenta', on.deleteAccount, 'primary', state.busy),
    ]),
  ];
}

function signedOutView(state, on) {
  return [
    note('Entra con tu cuenta de Google para ver a tu grupo en el mapa y compartir dónde estás.'),
    state.invite && note(`Te han invitado al grupo ${spacedCode(state.invite)}.`, 'friends__invite'),
    action('Entrar con Google', on.signIn, 'primary', state.busy),
    privacyLink(),
  ];
}

function joinForm(state, on) {
  const input = el('input', {
    className: 'friends__code',
    name: 'code',
    placeholder: 'Código de un grupo',
    'aria-label': 'Código de un grupo',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    maxlength: '12',
  });
  const form = el('form', { className: 'friends__join' }, [input, action('Unirme', null, 'ghost', state.busy)]);
  form.lastChild.type = 'submit';
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    on.join(input.value);
  });
  return form;
}

const groupLabel = ({ code, name }) => name ?? `Grupo ${spacedCode(code)}`;

/** The account's other groups, and the ways into one more. Only one group is in use at a time. */
function groupsSection(state, on) {
  const rows = state.groups.map((group) => {
    const isCurrent = group.code === state.group;
    return el('li', {}, [
      el(
        'button',
        {
          className: 'friends__group-row',
          type: 'button',
          'aria-current': isCurrent ? 'true' : null,
          disabled: isCurrent || state.busy,
          onClick: isCurrent ? null : () => on.switchGroup(group.code),
        },
        [
          el('span', { className: 'row__name', text: groupLabel(group) }),
          el('span', { className: 'row__detail', text: isCurrent ? 'En uso' : 'Cambiar a este' }),
        ],
      ),
    ]);
  });
  return el('section', { className: 'friends__groups' }, [
    el('h3', { className: 'friends__label', text: 'Tus grupos' }),
    state.groups.length > 1 && el('ul', { className: 'friends__list' }, rows),
    note(
      state.groups.length > 1
        ? 'Ves y compartes posición solo con el grupo en uso.'
        : 'Puedes estar en varios grupos y cambiar de uno a otro.',
      'friends__hint',
    ),
    action('Crear otro grupo', on.create, 'ghost', state.busy),
    joinForm(state, on),
  ]);
}

function noGroupView(state, on) {
  if (state.invite) {
    return [
      note(`Te han invitado al grupo ${spacedCode(state.invite)}.`, 'friends__invite'),
      action('Unirme al grupo', () => on.join(state.invite), 'primary', state.busy),
    ];
  }
  return [
    note('Crea un grupo y pasa el enlace a tus amigos, o únete con el código que te hayan dado.'),
    action('Crear grupo', on.create, 'primary', state.busy),
    joinForm(state, on),
  ];
}

function shareToggle(state, on) {
  const input = el('input', { type: 'checkbox', role: 'switch', checked: state.sharing, disabled: state.busy });
  input.addEventListener('change', () => on.share(input.checked));
  return el('label', { className: 'friends__share' }, [
    input,
    el('span', { className: 'friends__share-text' }, [
      el('span', { className: 'friends__share-title', text: 'Compartir mi posición' }),
      el('span', {
        className: 'friends__share-note',
        text: state.paused
          ? 'En pausa: el GPS está apagado o sin permiso, o estás fuera del mapa. Se reanuda al volver a abrir la app, o actívalo ahora.'
          : `Solo dentro del mapa. Tu grupo ve tu última posición hasta medianoche o hasta que dejes de compartir. ${SHARE_LIMIT}`,
      }),
    ]),
  ]);
}

/** Round avatar: the photo when there is one, the initials on the person's colour otherwise. */
function avatarDisc({ name, photo, color }, className = 'avatar__disc') {
  const disc = el('span', { className, style: { '--avatar': color }, text: initials(name) });
  if (photo) {
    const image = el('img', { className: 'avatar__photo', src: photo, alt: '', referrerpolicy: 'no-referrer' });
    image.addEventListener('error', () => image.remove());
    disc.append(image);
  }
  return disc;
}

/** Your own avatar and name, as the group sees them. */
function meRow(state, on) {
  const { profile, user } = state;
  return el('div', { className: 'friends__me' }, [
    avatarDisc({ ...profile, color: colorOf(user.uid) }),
    el('span', { className: 'row__text' }, [
      el('span', { className: 'row__name', text: profile.name }),
      el('span', { className: 'row__detail', text: 'Así te ve tu grupo' }),
    ]),
    action('Editar', on.editProfile, 'ghost', state.busy),
  ]);
}

/** A real button (reachable by keyboard) that opens the phone's gallery or camera. */
function photoPicker(on, busy) {
  const input = el('input', { type: 'file', accept: 'image/*', hidden: true });
  input.addEventListener('change', () => {
    const [file] = input.files;
    input.value = '';
    if (file) on.pickPhoto(file);
  });
  const button = action('Elegir foto', () => input.click(), 'ghost', busy);
  return el('span', {}, [button, input]);
}

function profileEditor(state, on) {
  const { draft, user } = state;
  const name = el('input', {
    className: 'friends__input',
    value: draft.name,
    maxlength: '40',
    autocomplete: 'nickname',
    'aria-label': 'Tu nombre',
  });
  name.addEventListener('input', () => on.draftName(name.value));
  return [
    el('div', { className: 'friends__editor' }, [
      avatarDisc({ ...draft, color: colorOf(user.uid) }, 'avatar__disc avatar__disc--big'),
      el('div', { className: 'friends__editor-photo' }, [
        photoPicker(on, state.busy),
        draft.photo && action('Quitar foto', on.dropPhoto, 'link', state.busy),
        el('span', { className: 'friends__hint', text: 'Desde la galería o la cámara. Se recorta en cuadrado.' }),
      ]),
    ]),
    el('label', { className: 'friends__field' }, [el('span', { className: 'friends__label', text: 'Tu nombre' }), name]),
    el('div', { className: 'friends__editor-actions' }, [
      action('Cancelar', on.cancelProfile, 'ghost', state.busy),
      action('Guardar', on.saveProfile, 'primary', state.busy),
    ]),
  ];
}

function memberRow(member, on) {
  const content = [
    avatarDisc(member),
    el('span', { className: 'row__text' }, [
      el('span', { className: 'row__name', text: member.name }),
      el('span', { className: 'row__detail', text: member.detail }),
    ]),
  ];
  const canFly = Boolean(member.point);
  return el('li', {}, [
    el(
      'button',
      {
        className: 'row friends__member',
        type: 'button',
        disabled: !canFly,
        dataset: { fresh: String(member.fresh) },
        onClick: canFly ? () => on.flyTo(member.point) : null,
      },
      content,
    ),
  ]);
}

function renameForm(state, on) {
  const input = el('input', {
    className: 'friends__input',
    value: state.groupName ?? '',
    maxlength: '40',
    placeholder: 'Por ejemplo: Los de siempre',
    'aria-label': 'Nombre del grupo',
  });
  const form = el('form', { className: 'friends__rename' }, [
    input,
    el('div', { className: 'friends__editor-actions' }, [
      action('Cancelar', on.cancelRename, 'ghost', state.busy),
      el('button', { className: 'friends__button friends__button--primary', type: 'submit', text: 'Guardar', disabled: state.busy }),
    ]),
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    on.saveGroupName(input.value);
  });
  queueMicrotask(() => input.focus());
  return form;
}

function inGroupView(state, on) {
  const others = state.roster;
  return [
    state.renaming
      ? renameForm(state, on)
      : action(state.groupName ? 'Cambiar el nombre del grupo' : 'Ponle nombre al grupo', on.renameGroup, 'link', state.busy),
    el('div', { className: 'friends__group' }, [
      el('span', { className: 'friends__label', text: 'Código' }),
      el('strong', { className: 'friends__group-code', text: spacedCode(state.group) }),
      action(state.copied ? 'Enlace copiado' : 'Invitar', on.invite, 'ghost'),
    ]),
    state.invite && state.invite !== state.group &&
      el('div', { className: 'friends__invite' }, [
        el('span', { text: `Te han invitado al grupo ${spacedCode(state.invite)}.` }),
        action('Unirme también', on.joinInvite, 'ghost', state.busy),
      ]),
    shareToggle(state, on),
    state.meeting &&
      el('button', { className: 'friends__meeting', type: 'button', onClick: () => on.flyTo(state.meeting) }, [
        el('span', { className: 'meeting-pin__badge', 'aria-hidden': 'true', text: '★' }),
        el('span', { className: 'row__text' }, [
          el('span', { className: 'row__name', text: state.meeting.name }),
          el('span', { className: 'row__detail', text: `${state.meeting.shared ? 'Punto de quedada del grupo' : 'Tu punto de quedada'} · ver en el mapa` }),
        ]),
      ]),
    others.length === 0
      ? note('Aún no hay nadie más. Pulsa «Invitar» y envía el enlace.')
      : el('ul', { className: 'friends__list' }, others.map((member) => memberRow(member, on))),
    groupsSection(state, on),
    accountFoot(state, on, action('Salir de este grupo', on.leave, 'link', state.busy)),
  ];
}

const SIGNED_IN = new Set(['noGroup', 'inGroup']);

const VIEWS = {
  loading: () => [note('Conectando…')],
  signedOut: signedOutView,
  noGroup: noGroupView,
  inGroup: inGroupView,
};

function content(state, on, signedIn) {
  if (signedIn && state.deleting) return deleteView(state, on);
  if (signedIn && state.editing) return profileEditor(state, on);
  return [signedIn && meRow(state, on), ...VIEWS[state.phase](state, on)];
}

/**
 * @param {HTMLElement} root
 * @param {object} state see createFriends
 * @param {Record<string, Function>} on action handlers
 */
export function renderFriendsSheet(root, state, on) {
  const signedIn = SIGNED_IN.has(state.phase) && state.profile;
  const children = [
    header(state.phase === 'inGroup' && state.groupName ? state.groupName : 'Amigos', on.close),
    ...content(state, on, signedIn),
    state.error && el('p', { className: 'friends__error', role: 'alert', text: state.error }),
    signedIn && !state.editing && !state.deleting && state.phase === 'noGroup' && accountFoot(state, on),
  ];
  root.replaceChildren(...children.filter(Boolean));
}
