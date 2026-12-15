import { FaqCard } from './FaqCard';
import { PostsCard } from './PostsCard';
import { PromotionsCard } from './PromotionsCard';
import { WebsiteSettingsCard } from './WebsiteSettingsCard';

/** "Вэбсайт" tab, admin only: chat, map, English, FAQ, offers and blog. Reviews are approved under "Тайлан". */
export function WebsiteTab() {
  return (
    <>
      <WebsiteSettingsCard />
      <PromotionsCard />
      <FaqCard />
      <PostsCard />
    </>
  );
}
