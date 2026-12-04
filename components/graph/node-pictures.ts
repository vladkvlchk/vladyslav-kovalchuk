/**
 * Loads the pictures that some nodes wear and gets them ready for the canvas.
 *
 * The graph draws a picture small, and at a size that changes with every
 * frame. Scaled down by a large factor a picture loses its thin lines, and
 * they come and go as the graph turns. So every picture is kept at full size
 * and at each half of it, and a thumbnail is drawn from the smallest copy that
 * still has enough pixels.
 */

/** A small copy of a picture, as the image optimizer serves it. */
export interface Thumbnail {
  src: string;
  /** The same picture for denser screens, in `srcset` syntax. */
  srcSet?: string;
}

/** Thumbnails by the site path of the picture they were made from. */
export type Thumbnails = Readonly<Record<string, Thumbnail>>;

/** A picture that is ready to draw. */
export interface Picture {
  /** Width over height of the part that is drawn. */
  aspect: number;
  /**
   * Draws the picture into a box of the canvas. The box is in CSS pixels;
   * `density` is the number of device pixels in one of them.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    density: number
  ): void;
}

export interface PictureLoader {
  /** The picture made from `path`, once it has loaded. The first call starts the download. */
  get(path: string): Picture | null;
  destroy(): void;
}

/** A picture wider or taller than this is cropped: a strip does not read as a thumbnail. */
const MAX_ASPECT = 2.2;
/** No copy is made below this width, in pixels. */
const SMALLEST_COPY = 64;

interface Copy {
  source: CanvasImageSource;
  width: number;
  height: number;
}

function prepare(image: HTMLImageElement): Picture {
  const copies: Copy[] = [{ source: image, width: image.naturalWidth, height: image.naturalHeight }];
  for (let last = copies[0]; last.width >= SMALLEST_COPY * 2; last = copies[copies.length - 1]) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(last.width / 2);
    canvas.height = Math.max(1, Math.round(last.height / 2));
    const context = canvas.getContext("2d");
    if (!context) break;
    context.drawImage(last.source, 0, 0, canvas.width, canvas.height);
    copies.push({ source: canvas, width: canvas.width, height: canvas.height });
  }

  const natural = image.naturalWidth / image.naturalHeight;
  const aspect = Math.min(MAX_ASPECT, Math.max(1 / MAX_ASPECT, natural));
  // A picture past the limit loses its sides, or its bottom: a page starts at the top.
  const keptWidth = Math.min(1, aspect / natural);
  const keptHeight = Math.min(1, natural / aspect);
  const left = (1 - keptWidth) / 2;

  return {
    aspect,
    draw(ctx, x, y, width, height, density) {
      const needed = (width * density) / keptWidth;
      // Copies go from large to small: take the last one that is wide enough.
      let copy = copies[0];
      for (const candidate of copies) {
        if (candidate.width < needed) break;
        copy = candidate;
      }
      ctx.drawImage(
        copy.source,
        left * copy.width,
        0,
        keptWidth * copy.width,
        keptHeight * copy.height,
        x,
        y,
        width,
        height
      );
    },
  };
}

/** `onLoad` is called each time a picture becomes ready to draw. */
export function createPictureLoader(thumbnails: Thumbnails, onLoad: () => void): PictureLoader {
  // `null` while a picture is on its way, and for good if it never arrives.
  const pictures = new Map<string, Picture | null>();
  let destroyed = false;

  function load(path: string) {
    const thumbnail = thumbnails[path];
    if (!thumbnail) return;
    // The browser picks the copy for this screen, as it does for an <img> on
    // the page, so both get the same file. But an image that came from a
    // `srcset` gives its size in CSS pixels. The picked file is opened once
    // more on its own, to know and to draw its real pixels.
    const picked = new Image();
    if (thumbnail.srcSet) picked.srcset = thumbnail.srcSet;
    picked.src = thumbnail.src;
    picked
      .decode()
      .then(() => {
        const image = new Image();
        image.src = picked.currentSrc || thumbnail.src;
        return image.decode().then(() => image);
      })
      .then(
        (image) => {
          if (destroyed || image.naturalWidth === 0 || image.naturalHeight === 0) return;
          pictures.set(path, prepare(image));
          onLoad();
        },
        // Without its picture a node stays a dot: nothing to report.
        () => {}
      );
  }

  return {
    get(path) {
      const known = pictures.get(path);
      if (known !== undefined) return known;
      pictures.set(path, null);
      load(path);
      return null;
    },
    destroy() {
      destroyed = true;
      pictures.clear();
    },
  };
}
