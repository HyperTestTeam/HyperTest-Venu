import { Suspense, lazy } from 'react';
import CampaignCalendar from '../promotions/components/CampaignCalendar';
import PromotionCarousel from '../promotions/components/PromotionCarousel';
import TutorialCarousel from '../tutorials/components/TutorialCarousel';
import MemberRewardStore from '../reward-store/MemberRewardStore';

const DealAlert = lazy(() => import('../promotions/components/DealAlert'));

export default function DashboardHomePage({ catalog, modalBlocked, mockContentEnabled = false, catalogUnavailable = false, productSection, rewardAccountId }) {

  return (
    <>
      {mockContentEnabled && <PromotionCarousel suspended={modalBlocked} />}
      {mockContentEnabled && <TutorialCarousel />}
      {mockContentEnabled && rewardAccountId && <MemberRewardStore key={rewardAccountId} accountId={rewardAccountId} />}
      {!mockContentEnabled && catalogUnavailable && (
        <section className="af-empty" role="status">
          <h1>Your dashboard is ready</h1>
          <p>Product discovery is unavailable because no catalog service is connected yet. Your account and dashboard navigation remain available.</p>
        </section>
      )}
      {productSection('Trending Zaylo products', catalog)}
      {mockContentEnabled && (
        <Suspense fallback={<div style={{ minHeight: 160 }} aria-hidden="true" />}>
          <DealAlert />
        </Suspense>
      )}
      {mockContentEnabled && <CampaignCalendar />}
      {productSection('Top-selling flash deals', catalog.slice(1, 5), 'flash-deals', 'af-flash')}
      {productSection('Most shared deals', catalog.slice(0, 4), 'most-shared')}
      {productSection(
        'Today’s top deals',
        [catalog[2], catalog[0], catalog[4]].filter(Boolean),
        'top-deals',
      )}
      {[...new Set(catalog.map(product => product.category))].map(category => (
        <div key={category}>
          {productSection(
            `${category} discoveries`,
            catalog.filter(product => product.category === category),
            `store?category=${category}`,
          )}
        </div>
      ))}
      {productSection('Sample best sellers', catalog.slice(2), 'store')}
      {productSection('Picked for your next share', [...catalog].reverse(), 'smart-affiliate')}
    </>
  );
}
