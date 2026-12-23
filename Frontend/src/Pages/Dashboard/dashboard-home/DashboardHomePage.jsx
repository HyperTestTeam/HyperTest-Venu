import { Suspense, lazy } from 'react';
import CampaignCalendar from '../promotions/components/CampaignCalendar';
import PromotionCarousel from '../promotions/components/PromotionCarousel';
import TutorialCarousel from '../tutorials/components/TutorialCarousel';
import MemberRewardStore from '../reward-store/MemberRewardStore';
import ZayloPeEcosystem from './ZayloPeEcosystem';
import { deriveHomeSections } from '../services/productCatalogService';

const DealAlert = lazy(() => import('../promotions/components/DealAlert'));

export default function DashboardHomePage({
  catalog = [],
  sections = null,
  modalBlocked,
  mockContentEnabled = false,
  memberRewardsDemoEnabled = mockContentEnabled,
  catalogState = {},
  productSection,
  rewardAccountId,
}) {
  const {
    trending,
    newArrivals,
    flashDeals,
    mostShared,
    topDeals,
  } = sections || deriveHomeSections(catalog);

  return (
    <>
      <PromotionCarousel suspended={modalBlocked} />
      <TutorialCarousel />
      {memberRewardsDemoEnabled && rewardAccountId && <MemberRewardStore key={rewardAccountId} accountId={rewardAccountId} />}
      {catalogState.error && catalog.length > 0 && (
        <section className="zp-catalog-status" role="alert">
          <p>{catalogState.error} Your previously loaded products are still available.</p>
          <button type="button" onClick={catalogState.retry}>Retry products</button>
        </section>
      )}
      {catalogState.refreshing && <span className="zp-loading-announcement" role="status">Refreshing products</span>}
      {productSection('Trending Zaylo products', trending, 'store', '', 'trending')}
      {productSection('New arrivals', newArrivals, 'store', '', 'new-arrivals')}
      {mockContentEnabled && (
        <Suspense fallback={<div style={{ minHeight: 160 }} aria-hidden="true" />}>
          <DealAlert />
        </Suspense>
      )}
      {mockContentEnabled && <CampaignCalendar />}
      {productSection('Flash deals', flashDeals, 'flash-deals', 'af-flash', 'flash-deals')}
      {productSection('Most shared deals', mostShared, 'most-shared', '', 'most-shared')}
      {productSection('Today’s top deals', topDeals, 'top-deals', '', 'top-deals')}
      <ZayloPeEcosystem />
    </>
  );
}
