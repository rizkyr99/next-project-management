/**
 * Small square images (profile photos, workspace images). The browser shrinks
 * the image before uploading, so it's always small; the server checks its
 * bytes. Stored privately as `<folder>/<ownerId>/<uuid>.<ext>` and served from
 * /api/<folder>/<ownerId>/<uuid>.<ext>: the URL is unguessable, names whose
 * image it is (so an image is only ever deleted for its owner) and carries
 * the type, so serving needs no database lookup.
 */

export const IMAGE_SIZE = 256;
export const IMAGE_MAX_BYTES = 512 * 1024;

const EXT_TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' } as const;
type ImageExt = keyof typeof EXT_TYPES;

const OWNER_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const FILE_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(png|jpg|gif|webp)$/;

export function imageExt(contentType: string): ImageExt | null {
  const found = Object.entries(EXT_TYPES).find(([, type]) => type === contentType);
  return found ? (found[0] as ImageExt) : null;
}

export interface ImagePaths {
  /** An owner's file name → its storage key and type; null for anything else. */
  parse: (ownerId: string, file: string) => { key: string; contentType: string } | null;
  /** The URL the app uses for an owner's file. */
  url: (ownerId: string, file: string) => string;
  /**
   * The storage key behind a stored URL, if it's this owner's own upload. Null
   * for an outside URL (a Google photo) or someone else's: those are never deleted.
   */
  ownKey: (image: string | null | undefined, ownerId: string) => string | null;
}

export function imagePaths(folder: 'avatars' | 'workspace-images'): ImagePaths {
  const parse: ImagePaths['parse'] = (ownerId, file) => {
    const match = FILE_PATTERN.exec(file);
    if (!match || !OWNER_PATTERN.test(ownerId)) return null;
    return { key: `${folder}/${ownerId}/${match[1]}.${match[2]}`, contentType: EXT_TYPES[match[2] as ImageExt] };
  };
  const url: ImagePaths['url'] = (ownerId, file) => `/api/${folder}/${ownerId}/${file}`;
  return {
    parse,
    url,
    ownKey: (image, ownerId) => {
      const prefix = url(ownerId, '');
      if (!image?.startsWith(prefix)) return null;
      return parse(ownerId, image.slice(prefix.length))?.key ?? null;
    },
  };
}
