import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { useCharacterStore } from '../src/stores/character'
import MoreActionsMenu from '../src/components/MoreActionsMenu.vue'
import { useAuthStore } from '../src/stores/authStore'
import { useGuildStore } from '../src/stores/guildStore'
import { useFeedbackStore } from '../src/stores/feedbackStore'
import { useOnboardingTour } from '../src/composables/useOnboardingTour'
import { createBlankCharacter } from '../src/domain'

vi.mock('vue-router', () => ({
  useRoute: vi.fn(() => ({ query: {}, name: undefined, fullPath: '/' })),
  useRouter: vi.fn(() => ({
    currentRoute: { value: { path: '/identity' } },
    push: vi.fn(async () => {}),
  })),
}))

vi.mock('../src/infra/supabaseClient', () => ({
  createSupabaseClient: vi.fn(() => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signInWithOAuth: vi.fn(),
      signOut: vi.fn(),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      setSession: vi.fn(),
    },
  })),
}))

// Stub GuildSelector to avoid onMounted side-effects (API calls)
vi.mock('../src/components/GuildSelector.vue', () => ({
  default: defineComponent({
    name: 'GuildSelector',
    template: '<div class="guild-selector-mock">GuildSelector Mock</div>',
  }),
}))

// Stub GuildManagementModal to avoid complex modal rendering in tests
vi.mock('../src/components/modals/GuildManagementModal.vue', () => ({
  default: defineComponent({
    name: 'GuildManagementModal',
    props: { isOpen: Boolean },
    emits: ['close'],
    template: '<div v-if="isOpen" class="guild-management-modal-mock">GuildManagementModal Mock</div>',
  }),
}))

// Mock idb-keyval used by guildStore
vi.mock('idb-keyval', () => ({
  get: vi.fn(() => Promise.resolve()),
  set: vi.fn(() => Promise.resolve()),
  del: vi.fn(() => Promise.resolve()),
}))

// Mock fetch for guildStore API calls
global.fetch = vi.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve([]),
  }),
) as unknown as typeof fetch

// Mock getSupabaseClient to return null (graceful degradation)
vi.mock('../src/infra/sharingService', () => ({
  getSupabaseClient: vi.fn(() => null),
  loadCharacterFromSupabase: vi.fn(),
  saveCharacterToSupabase: vi.fn(),
  updateCharacterNameInSupabase: vi.fn(),
  deleteCharacterFromSupabase: vi.fn(),
  listUserCharacters: vi.fn(),
}))

describe('MoreActionsMenu', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  function mountOpen() {
    return mount(MoreActionsMenu, {
      props: { modelValue: true },
      attachTo: document.body,
      global: {
        stubs: {
          AuthButton: false,
        },
      },
    })
  }

  function bodyHtml(): string {
    return document.body.innerHTML
  }

  function bodyText(): string {
    return document.body.textContent ?? ''
  }

  describe('Discord Auth integration', () => {
    it('renders AuthButton in the mobile menu', () => {
      mountOpen()
      expect(bodyText()).toContain('Login with Discord')
    })

    it('renders AuthButton with user info when authenticated', async () => {
      const authStore = useAuthStore()
      authStore.status = 'authenticated'
      authStore.discordUsername = 'Dungeon Master'

      mountOpen()
      await new Promise((r) => setTimeout(r, 10))

      expect(bodyText()).toContain('Dungeon Master')
    })
  })

  describe('Guild Selector integration', () => {
    it('renders GuildSelector component in the mobile menu', () => {
      mountOpen()
      expect(bodyText()).toContain('GuildSelector Mock')
    })

    it('renders GuildSelector before AuthButton in DOM order', () => {
      mountOpen()

      const html = bodyHtml()
      const guildSelectorIndex = html.indexOf('GuildSelector Mock')
      const authButtonIndex = html.indexOf('Login with Discord')

      expect(guildSelectorIndex).toBeGreaterThanOrEqual(0)
      expect(authButtonIndex).toBeGreaterThan(guildSelectorIndex)
    })
  })

  describe('Feedback entry point availability', () => {
    it('renders the Give Feedback tile when the feedback service is available', () => {
      const feedbackStore = useFeedbackStore()
      feedbackStore.availability = 'available'

      mountOpen()
      expect(bodyText()).toContain('Give Feedback')
    })

    it('hides the Give Feedback tile when the feedback service is unavailable', () => {
      const feedbackStore = useFeedbackStore()
      feedbackStore.availability = 'unavailable'

      mountOpen()
      expect(bodyText()).not.toContain('Give Feedback')
    })

    it('hides the Give Feedback tile while availability is unknown', () => {
      const feedbackStore = useFeedbackStore()
      feedbackStore.availability = 'unknown'

      mountOpen()
      expect(bodyText()).not.toContain('Give Feedback')
    })
  })

  describe('Restart tour', () => {
    it('starts the onboarding tour from the mobile actions sheet', async () => {
      const target = document.createElement('div')
      target.setAttribute('data-tour', 'sheet-header')
      document.body.appendChild(target)

      mountOpen()

      const restart = Array.from(document.body.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Restart Tour'),
      )
      expect(restart).toBeDefined()
      restart!.click()
      await flushPromises()

      expect(useOnboardingTour().active.value).toBe(true)
      useOnboardingTour().skip()
    })
  })

  describe('Guild Management modal trigger', () => {
    it('renders "Manage Server Homebrew" button when user is admin', () => {
      const authStore = useAuthStore()
      authStore.status = 'authenticated'

      const guildStore = useGuildStore()
      guildStore.$patch({
        guilds: [
          { id: 'guild-admin', name: 'Admin Guild', icon: null, owner: false, permissions: '8', features: [] },
        ],
        activeGuildId: 'guild-admin',
        isLoading: false,
      })

      mountOpen()
      expect(bodyText()).toContain('Manage Server Homebrew')
    })

    it('does not render "Manage Server Homebrew" button when user is not admin', () => {
      const guildStore = useGuildStore()
      guildStore.$patch({
        guilds: [
          { id: 'guild-reg', name: 'Normal Guild', icon: null, owner: false, permissions: '0', features: [] },
        ],
        activeGuildId: 'guild-reg',
        isLoading: false,
      })

      mountOpen()
      expect(bodyText()).not.toContain('Manage Server Homebrew')
    })
  })
})
describe('MoreActionsMenu submenu', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  function clickTestId(id: string): void {
    const el = document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
    expect(el).not.toBeNull()
    el!.click()
  }

  it('keeps the main menu short and groups transfer actions in a submenu', async () => {
    const store = useCharacterStore()
    store.currentCharacterData = null as never
    mount(MoreActionsMenu, { props: { modelValue: true }, attachTo: document.body })

    expect(document.body.textContent).toContain('Import & Export')
    expect(document.body.textContent).toContain('+ New Character')
    expect(document.body.textContent).not.toContain('Import Spells, Feats & Subclasses')

    clickTestId('more-import-export')
    await flushPromises()

    const panel = document.body.querySelector('[data-testid="more-transfer-panel"]')
    expect(panel?.textContent).toContain('Import Spells, Feats & Subclasses')
    expect(panel?.textContent).toContain('Import Character')
    expect(panel?.textContent).not.toContain('Export JSON')
    expect(panel?.textContent).not.toContain('Print Sheet')
    expect(document.body.textContent).not.toContain('Save to Library')
  })

  it('returns to the main menu from the submenu', async () => {
    useCharacterStore().currentCharacterData = createBlankCharacter()
    mount(MoreActionsMenu, { props: { modelValue: true }, attachTo: document.body })
    clickTestId('more-import-export')
    await flushPromises()
    clickTestId('more-transfer-back')
    await flushPromises()

    expect(document.body.textContent).toContain('Reopen creation guide')
    expect(document.body.textContent).not.toContain('Import Spells, Feats & Subclasses')
  })

  it('puts Print Sheet last in the main menu', () => {
    const store = useCharacterStore()
    store.currentCharacterData = createBlankCharacter()
    mount(MoreActionsMenu, { props: { modelValue: true }, attachTo: document.body })

    expect(document.body.querySelector('[data-testid="more-print"]')).not.toBeNull()
    const text = document.body.textContent ?? ''
    for (const before of ['Import & Export', 'Reopen creation guide', 'Restart Tour']) {
      expect(text.indexOf('Print Sheet')).toBeGreaterThan(text.indexOf(before))
    }
  })

  it('puts Share Online immediately above Print Sheet', () => {
    useCharacterStore().currentCharacterData = createBlankCharacter()
    mount(MoreActionsMenu, { props: { modelValue: true }, attachTo: document.body })

    const order = Array.from(document.body.querySelectorAll('button')).map(
      (button) => button.dataset.testid,
    )
    expect(order.indexOf('more-share')).toBeGreaterThan(-1)
    expect(order.indexOf('more-print')).toBe(order.indexOf('more-share') + 1)
  })

  it('orders transfer actions with Import Character first and Export JSON last', async () => {
    useCharacterStore().currentCharacterData = createBlankCharacter()
    mount(MoreActionsMenu, { props: { modelValue: true }, attachTo: document.body })

    clickTestId('more-import-export')
    await flushPromises()

    const panel = document.body.querySelector('[data-testid="more-transfer-panel"]')
    const text = panel?.textContent ?? ''
    expect(text.indexOf('Import Character')).toBeGreaterThan(-1)
    expect(text.indexOf('Import Character')).toBeLessThan(text.indexOf('Import Spells'))
    expect(text.indexOf('Import Spells')).toBeLessThan(text.indexOf('Export JSON'))
  })
})
