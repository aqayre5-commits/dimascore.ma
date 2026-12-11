const SVG_PAINT = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
] as const;

function chartSvg(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const copies = [clone, ...clone.querySelectorAll<SVGElement>('*')];
  [svg, ...svg.querySelectorAll('*')].forEach((element, index) => {
    const style = getComputedStyle(element);
    for (const property of SVG_PAINT) {
      copies[index].style.setProperty(property, style.getPropertyValue(property));
    }
  });
  clone.querySelectorAll('text, .tracker-chart-crosshair').forEach((element) => element.remove());
  const markup = new XMLSerializer().serializeToString(clone);
  return `data:image/svg+xml,${encodeURIComponent(markup)}`;
}

async function decodeImage(src: string, anonymous = false) {
  const image = new Image();
  if (anonymous) image.crossOrigin = 'anonymous';
  image.src = src;
  await image.decode();
  return image;
}

function setChartFont(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration) {
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  ctx.textBaseline = 'middle';
}

function paintText(ctx: CanvasRenderingContext2D, element: HTMLElement, frame: DOMRect) {
  const text = element.firstChild;
  if (!(text instanceof Text)) return;
  const range = document.createRange();
  const lines = new Map<number, { text: string; left: number; right: number; height: number }>();
  let offset = 0;
  for (const character of text.data) {
    range.setStart(text, offset);
    offset += character.length;
    range.setEnd(text, offset);
    const { top, left, right, height } = range.getBoundingClientRect();
    const line = lines.get(top);
    if (line) {
      line.text += character;
      line.left = Math.min(line.left, left);
      line.right = Math.max(line.right, right);
    } else {
      lines.set(top, { text: character, left, right, height });
    }
  }

  const style = getComputedStyle(element);
  const rtl = style.direction === 'rtl';
  setChartFont(ctx, style);
  ctx.fillStyle = style.color;
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  for (const [top, line] of lines) {
    ctx.fillText(
      line.text,
      (rtl ? line.right : line.left) - frame.left,
      top - frame.top + line.height / 2,
    );
  }
}

async function chartPng(chart: HTMLElement) {
  await document.fonts.ready;
  const frame = chart.getBoundingClientRect();
  const scale = Math.max(2, 1080 / frame.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(frame.width * scale);
  canvas.height = Math.ceil(frame.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Chart canvas is unavailable');

  const style = getComputedStyle(chart);
  ctx.scale(scale, scale);
  ctx.fillStyle = style.backgroundColor;
  ctx.fillRect(0, 0, frame.width, frame.height);
  ctx.strokeStyle = style.borderTopColor;
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, frame.width - 1, frame.height - 1, parseFloat(style.borderTopLeftRadius));
  ctx.stroke();
  for (const element of chart.querySelectorAll<HTMLElement>('[data-chart-image-text]')) {
    paintText(ctx, element, frame);
  }

  await Promise.all([
    ...Array.from(
      chart.querySelectorAll<SVGSVGElement>('[data-tracker-plot], .tracker-chart-key'),
      async (svg) => {
        const { x, y, width, height } = svg.getBoundingClientRect();
        const image = await decodeImage(chartSvg(svg));
        ctx.drawImage(image, x - frame.left, y - frame.top, width, height);
      },
    ),
    ...Array.from(chart.querySelectorAll<HTMLImageElement>('img'), async (source) => {
      const { x, y, width, height } = source.getBoundingClientRect();
      try {
        const src = new URL(source.currentSrc || source.src, document.baseURI);
        const image = await decodeImage(src.href, src.origin !== window.location.origin);
        const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
        const targetWidth = fit * image.naturalWidth;
        const targetHeight = fit * image.naturalHeight;
        ctx.drawImage(
          image,
          x - frame.left + (width - targetWidth) / 2,
          y - frame.top + (height - targetHeight) / 2,
          targetWidth,
          targetHeight,
        );
      } catch {
        // Keep the team name and line key if the crest cannot be exported.
      }
    }),
  ]);
  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  for (const label of chart.querySelectorAll<SVGTextElement>('[data-tracker-plot] text')) {
    const { x, y, width, height } = label.getBoundingClientRect();
    const style = getComputedStyle(label);
    setChartFont(ctx, style);
    ctx.fillStyle = style.fill;
    ctx.fillText(label.textContent ?? '', x - frame.left + width / 2, y - frame.top + height / 2);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Chart PNG encoding failed'))),
      'image/png',
    );
  });
}

export async function createChartImage(chart: HTMLElement, filename: string) {
  const image = await chartPng(chart);
  const file = new File([image], filename, { type: 'image/png' });
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return { file, url };
}
