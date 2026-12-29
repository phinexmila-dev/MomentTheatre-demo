// Lazy loader for the 163 KB built-in default avatar bundle so startup stays light.
let avatarModulePromise = null;
let cachedAvatars = null;

export function loadDefaultAvatars() {
  if (cachedAvatars) return Promise.resolve(cachedAvatars);
  avatarModulePromise ||= import('./avatar-data.js?v=1.4.21')
    .then(mod => {
      cachedAvatars = { USER_AVATAR: mod.USER_AVATAR, CHAR_AVATAR: mod.CHAR_AVATAR };
      return cachedAvatars;
    })
    .catch(err => {
      avatarModulePromise = null;
      throw err;
    });
  return avatarModulePromise;
}

export function getCachedDefaultAvatars() {
  return cachedAvatars;
}
