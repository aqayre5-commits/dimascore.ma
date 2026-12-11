import { botolaTrackerRoute } from '@/components/league/tracker/BotolaTrackerRoute';

const route = botolaTrackerRoute('ar');
export const generateMetadata = route.generateMetadata;
export default route.Page;
