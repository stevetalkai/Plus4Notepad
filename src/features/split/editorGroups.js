export const EDITOR_ROLES = Object.freeze(['primary', 'secondary', 'tertiary', 'quaternary']);
export const groupRole = number => Number.isInteger(number) ? EDITOR_ROLES[number - 1] ?? null : null;
export const roleNumber = role => EDITOR_ROLES.indexOf(role) + 1;

export function roleDocumentId(split, role) {
  return role === 'primary' ? split.session.activeId : split[`${role}Id`] ?? null;
}

export function roleEditor(split, role) {
  return split[`${role}Editor`] ?? null;
}
