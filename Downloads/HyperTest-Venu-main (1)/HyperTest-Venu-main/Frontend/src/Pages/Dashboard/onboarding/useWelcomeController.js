import { useCallback, useEffect } from 'react';
import { getStoredAuthToken } from '../../../Services/authSession';
import { accountSessionStore } from '../../MyAccount/accountSessionStore';
import { INTRO_LOGIN_PENDING, claimIntroductionDisplay, introductionUserId, onboardingPreferenceKey, recordIntroductionOpened } from '../utils/onboarding';
import { getWelcomeCampaign } from './welcomeCampaignProvider';
import { isActiveWelcomeMember, markFirstIntroductionShown, needsFirstIntroduction } from './welcomeStorage';

export default function useWelcomeController({ auth, onboard, setOnboard }) {
  useEffect(() => {
    if (!auth?.token || !auth?.email || onboard !== null) return undefined;
    let active = true;
    let revision = 0;
    const check = async () => {
      const current = ++revision;
      try { if (sessionStorage.getItem(INTRO_LOGIN_PENDING) !== '1') return; } catch { return; }
      const profile = accountSessionStore.peekProfile({ token: auth.token, email: auth.email });
      if (!isActiveWelcomeMember(profile)) return;
      const id = introductionUserId(profile, auth.email);
      if (!id) return;
      try {
        const key = await onboardingPreferenceKey(id);
        const firstTime = needsFirstIntroduction(window.localStorage, key);
        const campaign = firstTime ? null : await getWelcomeCampaign();
        if (!active || current !== revision || !getStoredAuthToken()) return;
        if (claimIntroductionDisplay({ key, persistent: window.localStorage, session: window.sessionStorage })) {
          setOnboard({ key, kind: firstTime ? 'introduction' : 'campaign', campaign });
        }
      } catch { /* Optional welcome must never block account access. */ }
    };
    const unsubscribe = accountSessionStore.subscribe(check);
    check();
    return () => { active = false; unsubscribe(); };
  }, [auth, onboard, setOnboard]);
  return useCallback(() => {
    if (!onboard?.key || !getStoredAuthToken()) return;
    try {
      recordIntroductionOpened({ key: onboard.key, persistent: window.localStorage, session: window.sessionStorage });
      if (onboard.kind === 'introduction') markFirstIntroductionShown(window.localStorage, onboard.key);
    } catch { /* Manual replay remains available. */ }
  }, [onboard, auth]);
}
