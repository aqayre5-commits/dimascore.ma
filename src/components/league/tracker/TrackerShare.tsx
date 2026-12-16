'use client';

import { Plus, Share2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  captureTrackerShareSnapshot,
  createTrackerSharePng,
  createTrackerShareSvg,
  trackerShareChartData,
  trackerShareDataUrl,
  trackerShareDescription,
  trackerShareImageAlt,
  trackerShareFormats,
  type TrackerShareFormat,
  type TrackerShareSnapshot,
} from './tracker-share-export';
import './tracker-v3-share.css';

const copy = {
  ar: {
    share: 'مشاركة الرسم',
    close: 'إغلاق نافذة المشاركة',
    data: 'عرض بيانات الرسم',
    format: 'تنسيق الصورة',
    formats: { portrait: 'عمودي', square: 'مربع', story: 'قصة', landscape: 'أفقي' },
    preparing: 'جارٍ إعداد الصورة…',
    png: 'تنزيل PNG',
    svg: 'تنزيل SVG',
    copy: 'نسخ رابط المقارنة',
    native: 'مشاركة الصورة',
    copied: 'تم نسخ رابط المقارنة.',
    fallback: 'رابط المقارنة للنسخ اليدوي',
    prepareError: 'تعذّر إعداد الصورة. يمكنك نسخ رابط المقارنة.',
    pngError: 'تعذّر إنشاء PNG. يمكنك تنزيل SVG.',
    shareError: 'تعذّرت مشاركة الصورة. يمكنك تنزيلها.',
  },
  fr: {
    share: 'Partager le graphique',
    close: 'Fermer la fenêtre de partage',
    data: 'Voir les données du graphique',
    format: 'Format de l’image',
    formats: { portrait: 'Portrait', square: 'Carré', story: 'Story', landscape: 'Paysage' },
    preparing: 'Préparation de l’image…',
    png: 'Télécharger le PNG',
    svg: 'Télécharger le SVG',
    copy: 'Copier le lien de comparaison',
    native: 'Partager l’image',
    copied: 'Lien de comparaison copié.',
    fallback: 'Lien de comparaison à copier',
    prepareError: 'L’image n’a pas pu être préparée. Vous pouvez copier le lien de comparaison.',
    pngError: 'Le PNG n’a pas pu être créé. Vous pouvez télécharger le SVG.',
    shareError: 'L’image n’a pas pu être partagée. Vous pouvez la télécharger.',
  },
  en: {
    share: 'Share chart',
    close: 'Close sharing dialog',
    data: 'View chart data',
    format: 'Image format',
    formats: { portrait: 'Portrait', square: 'Square', story: 'Story', landscape: 'Landscape' },
    preparing: 'Preparing the image…',
    png: 'Download PNG',
    svg: 'Download SVG',
    copy: 'Copy comparison link',
    native: 'Share image',
    copied: 'Comparison link copied.',
    fallback: 'Comparison link to copy',
    prepareError: 'The image could not be prepared. You can copy the comparison link.',
    pngError: 'The PNG could not be created. You can download the SVG.',
    shareError: 'The image could not be shared. You can download it.',
  },
} as const;

type ExportFile = { file: File; url: string };
type ExportResult =
  | { status: 'preparingPng'; svg: ExportFile }
  | { status: 'ready'; svg: ExportFile; png: ExportFile }
  | { status: 'pngError'; svg: ExportFile }
  | { status: 'error' };

function shareSupported(file: File) {
  try {
    return (
      typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true
    );
  } catch {
    return false;
  }
}

export function TrackerShare({ snapshot }: { snapshot: Omit<TrackerShareSnapshot, 'theme'> }) {
  const strings = copy[snapshot.locale];
  const titleId = useId();
  const dataId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [frozen, setFrozen] = useState<TrackerShareSnapshot>();
  const [format, setFormat] = useState<TrackerShareFormat>('portrait');
  const [result, setResult] = useState<ExportResult>();
  const [feedback, setFeedback] = useState<'copied' | 'copyError' | 'shareError'>();
  const [comparison, setComparison] = useState('');

  useEffect(() => {
    if (!frozen) return;
    let active = true;

    async function prepare(frozenSnapshot: TrackerShareSnapshot) {
      try {
        const svgFile = await createTrackerShareSvg(frozenSnapshot, format);
        if (!active) return;
        // The website's image policy allows data URLs for self-contained exports.
        const svg = { file: svgFile, url: await trackerShareDataUrl(svgFile) };
        if (!active) return;
        setResult({ status: 'preparingPng', svg });

        try {
          const pngFile = await createTrackerSharePng(svg.url, frozenSnapshot, format);
          if (!active) return;
          const png = { file: pngFile, url: await trackerShareDataUrl(pngFile) };
          if (!active) return;
          setResult({ status: 'ready', svg, png });
        } catch {
          if (active) setResult({ status: 'pngError', svg });
        }
      } catch {
        if (active) setResult({ status: 'error' });
      }
    }

    void prepare(frozen);
    return () => {
      active = false;
    };
  }, [format, frozen]);

  function open() {
    if (!dialog.current || dialog.current.open) return;
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const captured = captureTrackerShareSnapshot({ ...snapshot, theme });
    setFrozen(captured);
    setFormat('portrait');
    setResult(undefined);
    setFeedback(undefined);
    setComparison(new URL(captured.comparisonHref, window.location.origin).href);
    dialog.current.showModal();
  }

  function close() {
    setFrozen(undefined);
    setResult(undefined);
    setFeedback(undefined);
    trigger.current?.focus();
  }

  function changeFormat(value: TrackerShareFormat) {
    if (value === format) return;
    setResult(undefined);
    setFormat(value);
    setFeedback(undefined);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(comparison);
      setFeedback('copied');
    } catch {
      setFeedback('copyError');
    }
  }

  async function shareImage(file: File) {
    if (!frozen || !shareSupported(file)) return;
    try {
      await navigator.share({ title: trackerShareDescription(frozen), files: [file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        setFeedback('shareError');
    }
  }

  const svg = result && 'svg' in result ? result.svg : undefined;
  const png = result?.status === 'ready' ? result.png : undefined;
  const preparing = !result || result.status === 'preparingPng';
  const alt = frozen ? trackerShareImageAlt(frozen) : '';
  const data = frozen ? trackerShareChartData(frozen) : undefined;

  return (
    <>
      <button type="button" className="tracker-v3-share-trigger" ref={trigger} onClick={open}>
        <Share2 size={16} aria-hidden="true" />
        {strings.share}
      </button>
      <dialog className="tracker-v3-share" ref={dialog} onClose={close} aria-labelledby={titleId}>
        <header className="tracker-v3-share-header">
          <h2 id={titleId}>{strings.share}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={strings.close}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <label className="tracker-v3-share-format">
          {strings.format}
          <select
            value={format}
            onChange={(event) => changeFormat(event.currentTarget.value as TrackerShareFormat)}
          >
            {Object.entries(trackerShareFormats).map(([name, preset]) => (
              <option key={name} value={name}>
                {strings.formats[name as TrackerShareFormat]} · {preset.ratio}
              </option>
            ))}
          </select>
        </label>
        {svg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="tracker-v3-share-preview"
            src={png?.url ?? svg.url}
            alt={alt}
            aria-details={data ? dataId : undefined}
          />
        )}
        {data && (
          <details id={dataId} className="tracker-v3-data tracker-v3-share-data">
            <summary>
              {strings.data}
              <Plus size={16} aria-hidden="true" />
            </summary>
            {data.series.length > 0 ? (
              <div
                className="tracker-v3-share-data-scroll"
                role="region"
                aria-label={strings.data}
                tabIndex={0}
              >
                <table className="tracker-v3-table">
                  <caption className="sr-only">{data.metric}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{data.roundLabel}</th>
                      {data.series.map(({ club }) => (
                        <th scope="col" key={club.id}>
                          <bdi>{club.name}</bdi>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rounds.map((round, index) => (
                      <tr key={round}>
                        <th scope="row">
                          <bdi>{round}</bdi>
                        </th>
                        {data.series.map(({ club, values }) => (
                          <td key={club.id}>
                            {values[index] === null ? (
                              <>
                                <span aria-hidden="true">—</span>
                                <span className="sr-only">{data.missing}</span>
                              </>
                            ) : (
                              <bdi>{values[index]}</bdi>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="tracker-v3-data-note">{data.missing}</p>
            )}
          </details>
        )}
        <div className="tracker-v3-share-actions">
          {png && (
            <a href={png.url} download={png.file.name} data-primary="true">
              {strings.png}
            </a>
          )}
          {svg && (
            <a href={svg.url} download={svg.file.name}>
              {strings.svg}
            </a>
          )}
          <button type="button" onClick={copyLink}>
            {strings.copy}
          </button>
          {png && shareSupported(png.file) && (
            <button type="button" onClick={() => shareImage(png.file)}>
              {strings.native}
            </button>
          )}
        </div>
        <div className="tracker-v3-share-feedback" aria-live="polite">
          {preparing && <p>{strings.preparing}</p>}
          {result?.status === 'error' && <p>{strings.prepareError}</p>}
          {result?.status === 'pngError' && <p>{strings.pngError}</p>}
          {feedback === 'copied' && <p>{strings.copied}</p>}
          {feedback === 'shareError' && <p>{strings.shareError}</p>}
          {feedback === 'copyError' && (
            <label className="tracker-v3-share-fallback">
              {strings.fallback}
              <input
                readOnly
                value={comparison}
                dir="ltr"
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
        </div>
      </dialog>
    </>
  );
}
