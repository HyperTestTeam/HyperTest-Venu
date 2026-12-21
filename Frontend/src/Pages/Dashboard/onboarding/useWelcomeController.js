import { useCallback, useEffect } from 'react';
import { accountSessionStore } from '../../MyAccount/accountSessionStore';
import { authSession } from '../../../auth/session';
import { INTRO_LOGIN_PENDING, claimIntroductionDisplay, introductionUserId, onboardingPreferenceKey, recordIntroductionOpened } from '../utils/onboarding';
import { automaticWelcomeKind, isVerifiedWelcomeProfile, markFirstIntroductionShown } from './welcomeStorage';

export default function useWelcomeController({ auth, onboard, setOnboard, routeKey }) {
  const token = auth?.token;
  const email = auth?.email;
  useEffect(() => {
    if (auth?.status !== 'AUTHENTICATED' || !token || !email) return undefined;
    let active = true;
    let revision = 0;
    const check = async () => {
      const current = ++revision;
      try {
        if (sessionStorage.getItem(INTRO_LOGIN_PENDING) !== '1') return;
        const profile = accountSessionStore.peekProfile({ token, email });
        if (!isVerifiedWelcomeProfile(profile, email)) return;
        const id = introductionUserId(profile, email);
        if (!id) return;
        const key = await onboardingPreferenceKey(id);
        const liveAuth = authSession.getSnapshot();
        if (!active || current !== revision || liveAuth.status !== 'AUTHENTICATED' || liveAuth.token !== token || liveAuth.email !== email) return;
        const kind = automaticWelcomeKind(window.localStorage, key);
        if (!kind) {
          sessionStorage.removeItem(INTRO_LOGIN_PENDING);
          return;
        }
        if (claimIntroductionDisplay({ key, persistent: window.localStorage, session: window.sessionStorage })) {
          setOnboard({ key, kind, token, email, routeKey });
        }
      } catch { /* Optional welcome must never block account access. */ }
    };
    const unsubscribe = accountSessionStore.subscribe(check);
    check();
    return () => { active = false; unsubscribe(); };
  }, [auth, token, email, routeKey, setOnboard]);

  const onOpened = useCallback(() => {
    if (!onboard?.key || onboard.token !== token || onboard.email !== email) return;
    try {
      recordIntroductionOpened({ key: onboard.key, persistent: window.localStorage, session: window.sessionStorage });
      if (onboard.kind === 'registration') markFirstIntroductionShown(window.localStorage, onboard.key);
    } catch { /* Manual replay remains available. */ }
  }, [onboard, token, email]);

  const onDismiss = useCallback(() => {
    setOnboard(null);
  }, [setOnboard]);
  return { onOpened, onDismiss };
}
