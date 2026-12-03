// "Hoy en pistas": the runs the group has logged today, its badges and the summary to share.
import { colorOf } from '../lib/friends.js';
import { BADGES, badgeText, statsText } from '../lib/runs.js';
import { avatarDisc } from './avatar.js';
import { el } from './dom.js';

function badgePill(badge) {
  return el('span', { className: 'group-day__badge', dataset: { badge: badge.id }, title: BADGES[badge.id].note }, [
    el('span', { 'aria-hidden': 'true', text: BADGES[badge.id].emoji }),
    el('span', { text: badgeText(badge) }),
  ]);
}

function dayRow(row, isMe) {
  return el('li', { className: 'group-day__row' }, [
    avatarDisc({ ...row, color: colorOf(row.uid) }),
    el('span', { className: 'row__text' }, [
      el('span', { className: 'row__name', text: isMe ? `${row.name} (tú)` : row.name }),
      el('span', { className: 'row__detail', text: statsText(row) }),
      row.badges.length > 0 && el('span', { className: 'group-day__badges' }, row.badges.map(badgePill)),
    ]),
  ]);
}

/**
 * @param {object} state see createFriends: reads `today`, `user`, `copiedDay` and `busy`
 * @param {{shareDay: () => void}} on
 */
export function daySection(state, on) {
  const { rows } = state.today;
  const body =
    rows.length === 0
      ? [
          el('p', {
            className: 'friends__hint',
            text: 'Abre la ficha de una pista y pulsa «La he bajado». Aquí verás el día de todo el grupo y quién se lleva las insignias.',
          }),
        ]
      : [
          el('ul', { className: 'group-day__list' }, rows.map((row) => dayRow(row, row.uid === state.user.uid))),
          el('button', {
            className: 'friends__button friends__button--ghost',
            type: 'button',
            text: state.copiedDay ? 'Resumen copiado' : 'Compartir el resumen del día',
            disabled: state.busy,
            onClick: on.shareDay,
          }),
        ];
  return el('section', { className: 'group-day' }, [el('h3', { className: 'friends__label', text: 'Hoy en pistas' }), ...body]);
}
