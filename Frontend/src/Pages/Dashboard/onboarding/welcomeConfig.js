export const welcomeConfig = Object.freeze({
  registration: {
    title: 'Welcome to ZayloPe!',
    description: 'Your earning journey starts here. Discover products, share links and earn commission on eligible purchases.',
    artwork: new URL('../../../assets/illustrations/welcome/welcome-registration.svg', import.meta.url).href,
  },
  morning: {
    title: 'Good morning!',
    description: 'Start your day with fresh products and new opportunities.',
    artwork: new URL('../../../assets/illustrations/welcome/welcome-morning.svg', import.meta.url).href,
  },
  afternoon: {
    title: 'Good afternoon!',
    description: 'Discover exciting products and make the most of your day.',
    artwork: new URL('../../../assets/illustrations/welcome/welcome-afternoon.svg', import.meta.url).href,
  },
  evening: {
    title: 'Good evening!',
    description: "Explore today's deals and find something worth sharing.",
    artwork: new URL('../../../assets/illustrations/welcome/welcome-evening.svg', import.meta.url).href,
  },
  night: {
    title: 'Welcome back!',
    description: 'Discover products worth sharing tomorrow.',
    artwork: new URL('../../../assets/illustrations/welcome/welcome-night.svg', import.meta.url).href,
  },
});
