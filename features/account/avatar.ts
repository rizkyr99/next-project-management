import { imageExt, imagePaths } from '@/lib/image-paths';

/** I11: profile photos, stored and served as lib/image-paths.ts describes. */
export const avatars = imagePaths('avatars');

export const avatarExt = imageExt;
export const parseAvatar = avatars.parse;
export const avatarPath = avatars.url;
export const ownAvatarKey = avatars.ownKey;
