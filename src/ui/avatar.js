// The round picture of a person, shared by the lists of the "Amigos" sheet.
import { initials } from '../lib/friends.js';
import { el } from './dom.js';

/** Round avatar: the photo when there is one, the initials on the person's colour otherwise. */
export function avatarDisc({ name, photo, color }, className = 'avatar__disc') {
  const disc = el('span', { className, style: { '--avatar': color }, text: initials(name) });
  if (photo) {
    const image = el('img', { className: 'avatar__photo', src: photo, alt: '', referrerpolicy: 'no-referrer' });
    image.addEventListener('error', () => image.remove());
    disc.append(image);
  }
  return disc;
}
