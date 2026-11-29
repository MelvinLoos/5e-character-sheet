import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import ControlPanel from '../src/components/ControlPanel.vue'
import { useCharacterStore } from '../src/stores/character'
import { useFeedbackStore } from '../src/stores/feedbackStore'
import { useOnboardingTour } from '../src/composables/useOnboardingTour'
import { useAuthStore } from '../src/stores/authStore'
import { useGuildStore } from '../src/stores/guildStore'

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

vi.mock('vue-router', () => ({
  useRoute: vi.fn(() => ({ query: {}, name: undefined, fullPath: '/' })),
  useRouter: vi.fn(() => ({
    currentRoute: { value: { path: '/identity' } },
    push: vi.fn(async () => {}),
  })),
}))

// Stub GuildSelector to avoid onMounted side-effects (API calls)
vi.mock('../src/components/GuildSelector.vue', () => ({
  default: defineComponent({
    name: 'GuildSelector',
    template: '<div class="guild-selector-mock">GuildSelector Mock</div>',
  }),
}))

// Stub AuthButton to avoid supabase-related side-effects
vi.mock('../src/components/AuthButton.vue', () => ({
  default: defineComponent({
    name: 'AuthButton',
    template: '<div class="auth-button-mock">AuthButton Mock</div>',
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

function clickTestId(id: string): void {
  const el = document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
  expect(el).not.toBeNull()
  el!.click()
}

async function openTransferSubmenu(): Promise<void> {
  clickTestId('more-import-export')
  await nextTick()
}

function menuItemTexts(): string[] {
  return Array.from(document.body.querySelectorAll('[role="menuitem"]')).map(
    (el) => el.textContent?.trim() ?? '',
  )
}

describe('ControlPanel feedback entry point', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  function mountWithCharacter() {
    const store = useCharacterStore()
    store.currentCharacterData = {
      name: 'Tordek',
      title: '',
      jobInParty: '',
      class: null,
      renownTier: 1,
      renownMilestones: 0,
      species: null,
      background: null,
      pointBuyBaseScores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
      backgroundBonusSelections: { plusTwo: null, plusOne: null },
      abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      profBonus: 2,
      proficiencies: { savingThrows: [], skills: [] },
      combat: { ac: 10, hp_max: 10, hp_current: 10, speed: '30ft' },
      attacks: [],
      features: [],
      equipment: '',
      gold: 0,
      supply: 0,
      influence: 0,
      inventorySlots: 10,
      equippedGear: [],
      consumables: [],
      personality: { traits: '', ideal: '', bond: '', flaw: '', notes: '' },
      spellcasting: null,
      spells: [],
    } as never

    return mount(ControlPanel, {
      attachTo: document.body,
    })
  }

  function bodyText(): string {
    return document.body.textContent ?? ''
  }

  async function openMorePopover() {
    const moreButton = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('More'),
    )
    expect(moreButton).toBeDefined()
    ;(moreButton as HTMLButtonElement).click()
    await nextTick()
  }

  it('renders the Give Feedback menu item when the feedback service is available', async () => {
    const feedbackStore = useFeedbackStore()
    feedbackStore.availability = 'available'

    mountWithCharacter()
    await openMorePopover()

    expect(bodyText()).toContain('Give Feedback')
  })

  it('hides the Give Feedback menu item when the feedback service is unavailable', async () => {
    const feedbackStore = useFeedbackStore()
    feedbackStore.availability = 'unavailable'

    mountWithCharacter()
    await openMorePopover()

    expect(bodyText()).not.toContain('Give Feedback')
    // The rest of the popover still renders.
    expect(bodyText()).toContain('Import & Export')
  })

  it('hides the Give Feedback menu item while availability is unknown', async () => {
    const feedbackStore = useFeedbackStore()
    feedbackStore.availability = 'unknown'

    mountWithCharacter()
    await openMorePopover()

    expect(bodyText()).not.toContain('Give Feedback')
  })

  it('restarts the onboarding tour from the More popover', async () => {
    const target = document.createElement('div')
    target.setAttribute('data-tour', 'sheet-header')
    document.body.appendChild(target)

    const wrapper = mountWithCharacter()
    await openMorePopover()

    const restart = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Restart Tour'),
    )
    expect(restart).toBeDefined()
    restart!.click()
    await flushPromises()

    expect(useOnboardingTour().active.value).toBe(true)
    useOnboardingTour().skip()
    wrapper.unmount()
  })

  it('groups export and import actions in a submenu', async () => {
    mountWithCharacter()
    await openMorePopover()

    expect(bodyText()).toContain('Import & Export')
    expect(bodyText()).not.toContain('Import Spells, Feats & Subclasses')

    await openTransferSubmenu()

    expect(bodyText()).toContain('Export JSON')
    expect(bodyText()).toContain('Import Spells, Feats & Subclasses')
    expect(bodyText()).toContain('Import Character')
    expect(bodyText()).not.toContain('Reopen creation guide')

    const text = bodyText()
    expect(text.indexOf('Import Character')).toBeLessThan(text.indexOf('Import Spells'))
    expect(text.indexOf('Import Spells')).toBeLessThan(text.indexOf('Export JSON'))
  })

  it('renders Print Sheet as the last menu item', async () => {
    mountWithCharacter()
    await openMorePopover()

    const items = Array.from(document.body.querySelectorAll('[role="menuitem"]'))
    expect(items.length).toBeGreaterThan(0)
    expect(items[items.length - 1]?.textContent).toContain('Print Sheet')
  })

  it('renders Share Online immediately above Print Sheet', async () => {
    mountWithCharacter()
    await openMorePopover()

    const texts = menuItemTexts()
    const share = texts.findIndex((text) => text.includes('Share Online'))
    const print = texts.findIndex((text) => text.includes('Print Sheet'))
    expect(share).toBeGreaterThan(-1)
    expect(print).toBe(share + 1)
  })

  it('renders progression mode directly under Manage Server Homebrew', async () => {
    useAuthStore().status = 'authenticated'
    useGuildStore().$patch({
      guilds: [
        { id: 'guild-admin', name: 'Admin Guild', icon: null, owner: false, permissions: '8', features: [] },
      ],
      activeGuildId: 'guild-admin',
      isLoading: false,
    })

    mountWithCharacter()
    await openMorePopover()

    const texts = menuItemTexts()
    const admin = texts.findIndex((text) => text.includes('Manage Server Homebrew'))
    const progression = texts.findIndex((text) => text.includes('Use character levels'))
    expect(admin).toBeGreaterThan(-1)
    expect(progression).toBe(admin + 1)
  })
})

describe('ControlPanel without a character', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('still offers the More menu with import actions but hides character-only actions', async () => {
    const store = useCharacterStore()
    store.currentCharacterData = null as never
    mount(ControlPanel, { attachTo: document.body })

    const more = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('More'),
    )
    expect(more).toBeDefined()
    more!.click()
    await nextTick()

    const text = document.body.textContent ?? ''
    expect(text).toContain('Import & Export')
    expect(text).not.toContain('Import Spells, Feats & Subclasses')

    await openTransferSubmenu()

    const transferText = document.body.textContent ?? ''
    expect(transferText).toContain('Import Spells, Feats & Subclasses')
    expect(transferText).toContain('Import Character')
    expect(transferText).not.toContain('Export JSON')
    expect(transferText).not.toContain('Print Sheet')
  })
})
