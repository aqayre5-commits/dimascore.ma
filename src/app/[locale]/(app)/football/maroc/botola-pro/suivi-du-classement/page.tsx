import { botolaTrackerRoute } from '@/components/league/tracker/BotolaTrackerRoute';

const route = botolaTrackerRoute('fr');
export const generateMetadata = route.generateMetadata;
export default route.Page;
