import { NavLink, Outlet, useLocation } from 'react-router-dom';
import PageSentence from '../../components/PageSentence';
import { settingsPageKey } from '../../lib/pageSentences';
import { canAdministerShop } from '../../lib/roles';
import { SETTINGS_TABS, settingsPath } from '../../lib/settingsPaths';

/** The shop's Settings area inside the floor shell (one shell, rev 49 item 1):
 * the same tabs the hub had, under the floor's header and sidebar. The pages
 * keep their own light surface so their words read on the floor's dark theme
 * too (they are written in Tailwind's light classes, not the floor's tokens). */
export default function SettingsLayout() {
  const admin = canAdministerShop();
  const tabs = SETTINGS_TABS.filter((tab) => !tab.adminOnly || admin);
  const sentence = settingsPageKey(useLocation().pathname);
  return (
    <div className="mx-auto w-full max-w-5xl rounded-xl bg-white p-6 text-gray-900 shadow-sm" data-testid="settings-area">
      <h1 className="font-heading text-xl font-bold text-brand-dark">Settings</h1>

      <div className="mt-4 border-b border-gray-200">
        <nav className="flex flex-wrap gap-6" aria-label="Settings">
          {tabs.map((tab) => (
            <NavLink
              key={tab.slug}
              to={settingsPath(tab.slug)}
              className={({ isActive }) =>
                `border-b-2 pb-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-teak-dark text-teak-dark'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </div>

      {sentence ? <PageSentence page={sentence} className="mt-4" /> : null}
      <div className="mt-6">
        <Outlet />
      </div>
    </div>
  );
}
