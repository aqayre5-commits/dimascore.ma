import { botolaCalendarPage } from '@/lib/seo/botola-season-opener-route';

const { generateMetadata, Page } = botolaCalendarPage('ar');

// Next.js reads route exports statically.
export { generateMetadata };
export default Page;
