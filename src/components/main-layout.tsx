import { Layout } from 'antd';
import type { CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useUserInfo } from '@/utils/hooks';
import { useIsMobile } from '@/utils/responsive';
import { AccountDeletionBanner } from './account-deletion-banner';
import Footer from './footer';
import { OverseasBanner } from './overseas-banner';
import { PhoneReminderBanner } from './phone-binding';
import { QuotaNudgeBanner } from './quota-nudge-banner';
import TopNavigation from './top-navigation';

interface Style {
  header: CSSProperties;
  body: CSSProperties;
}

const MainLayout = () => {
  const { user } = useUserInfo();
  const location = useLocation();
  const isMobile = useIsMobile();
  const usesPublicChrome = [
    '/activate',
    '/change-email',
    '/delete-account',
    '/inactivated',
    '/login',
    '/register',
    '/reset-password',
    '/revert-email',
  ].some(
    (path) =>
      location.pathname === path || location.pathname.startsWith(`${path}/`),
  );
  const showAuthenticatedChrome = Boolean(user) && !usesPublicChrome;

  return (
    <Layout>
      {/* 登录、注册等未登录页面整页同一底色，顶栏和页脚不再分块 */}
      <Layout
        className={
          usesPublicChrome
            ? 'bg-container! [&_.ant-layout-footer]:bg-container! [&_.ant-layout-header]:border-transparent!'
            : undefined
        }
      >
        <Layout.Header
          style={{ ...style.header, paddingInline: isMobile ? 12 : 24 }}
        >
          <TopNavigation
            isMobile={isMobile}
            showAuthenticatedChrome={showAuthenticatedChrome}
          />
        </Layout.Header>
        <Layout.Content id="main-body" style={style.body}>
          {showAuthenticatedChrome && <AccountDeletionBanner />}
          {showAuthenticatedChrome && <PhoneReminderBanner />}
          {showAuthenticatedChrome && <OverseasBanner />}
          {showAuthenticatedChrome && <QuotaNudgeBanner />}
          <div className="flex-1">
            <Outlet />
          </div>
          <Footer />
        </Layout.Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;

const style: Style = {
  header: {
    background: 'var(--ant-color-bg-container)',
    minHeight: 56,
    height: 'auto',
    lineHeight: 'normal',
    display: 'flex',
    alignItems: 'center',
    borderBottom: '1px solid var(--ant-color-border-secondary)',
    boxShadow: 'none',
    zIndex: 10,
  },
  body: {
    overflow: 'auto',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    paddingBottom: 0,
  },
};
