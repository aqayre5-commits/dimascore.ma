import { botolaCalendarPage } from '@/lib/seo/botola-season-opener-route';

const { generateMetadata, Page } = botolaCalendarPage('fr');

// Next.js reads route exports statically.
export { generateMetadata };
export default Page;
