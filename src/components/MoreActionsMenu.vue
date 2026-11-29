<script setup lang="ts">
import { ref, watch, nextTick, computed } from 'vue'
import { useRoute } from 'vue-router'
import { useCharacterStore } from '@/stores/character'
import { useAuthStore } from '@/stores/authStore'
import { useGuildStore } from '@/stores/guildStore'
import { useFeedbackStore } from '@/stores/feedbackStore'
import { useCharacterActions } from '@/composables/useCharacterActions'
import { useOnboardingTour } from '@/composables/useOnboardingTour'
import { useCharacterCompletion } from '@/composables/useCharacterCompletion'
import CompletionBadge from './ui/CompletionBadge.vue'
import AuthButton from './AuthButton.vue'
import GuildSelector from './GuildSelector.vue'
import GuildManagementModal from './modals/GuildManagementModal.vue'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  showImport: []
  showCharacterImport: []
  showFeedback: []
}>()

const store = useCharacterStore()
useAuthStore()
const guildStore = useGuildStore()
const { startTour } = useOnboardingTour()
const { badges } = useCharacterCompletion()
// Optional so the sheet can mount without a router (unit tests)
const route = useRoute() as ReturnType<typeof useRoute> | undefined

/** Sections that don't fit on the mobile tab bar. */
const moreSections = [
  { name: 'feats', label: 'Feats', icon: 'military_tech' },
  { name: 'narrative', label: 'Narrative', icon: 'history_edu' },
] as const

/** Close the sheet and reopen the guided Create flow on this character. */
function reopenGuide() {
  close()
  store.openCreationGuide()
}

/** Close the sheet and replay the guided tour. */
function restartTour() {
  close()
  store.leaveGuide() // the tour points at the sheet, not the guided Create flow
  void nextTick().then(startTour)
}

const { characterSelectOptions, currentCharacterValue, selectCharacter, printSheet } =
  useCharacterActions()

const selectedCharacter = computed({
  get: () => currentCharacterValue.value,
  set: (value: string) => {
    if (selectCharacter(value)) close()
  },
})
const feedbackStore = useFeedbackStore()
const showGuildManagement = ref(false)
const menuRef = ref<HTMLDivElement | null>(null)
const firstItemRef = ref<HTMLButtonElement | null>(null)
const transferTriggerRef = ref<HTMLButtonElement | null>(null)
const transferPanelRef = ref<HTMLDivElement | null>(null)
const view = ref<'main' | 'transfer'>('main')
const transferOpen = computed(() => view.value === 'transfer')

function close() {
  emit('update:modelValue', false)
}

function openTransfer() {
  view.value = 'transfer'
  void nextTick().then(() => {
    transferPanelRef.value?.querySelector('button')?.focus()
  })
}

function closeTransfer() {
  view.value = 'main'
  void nextTick().then(() => {
    transferTriggerRef.value?.focus()
  })
}

function openImport() {
  close()
  emit('showImport')
}

function openCharacterImport() {
  close()
  emit('showCharacterImport')
}

function openFeedback() {
  close()
  emit('showFeedback')
}

function saveToLibrary() {
  store.saveToLibrary()
  close()
}

const SHARE_CONFIRM = 'Share this character online? Anyone with the link can view it.'

function shareCharacter() {
  if (!window.confirm(SHARE_CONFIRM)) return
  store.shareCharacter()
  close()
}

function exportCharacter() {
  store.exportCharacter()
  close()
}

function handlePrint() {
  printSheet()
  close()
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === menuRef.value) {
    close()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (view.value === 'transfer') closeTransfer()
    else close()
    return
  }

  if (event.key !== 'Tab') return

  const buttons = Array.from(menuRef.value?.querySelectorAll('button') ?? [])
  if (buttons.length === 0) return

  const firstButton = buttons[0]
  const lastButton = buttons[buttons.length - 1]
  if (!firstButton || !lastButton) return

  if (event.shiftKey && document.activeElement === firstButton) {
    event.preventDefault()
    lastButton.focus()
  } else if (!event.shiftKey && document.activeElement === lastButton) {
    event.preventDefault()
    firstButton.focus()
  }
}

function openGuildManagement() {
  showGuildManagement.value = true
  close()
}

watch(
  () => props.modelValue,
  async (isOpen) => {
    if (isOpen) {
      view.value = 'main'
      await nextTick()
      firstItemRef.value?.focus()
    }
  },
)
</script>

<template>
  <!-- Root wrapper so non-prop attributes (e.g. class="print:hidden") have
       a single DOM element to inherit on, avoiding Vue's fragment warning -->
  <div>
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="modelValue"
          ref="menuRef"
          class="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-end md:hidden"
          @click="handleBackdropClick"
          @keydown="handleKeydown"
          role="dialog"
          aria-modal="true"
          aria-label="More actions"
        >
          <Transition name="slide-up">
            <div
              v-if="modelValue"
              class="w-full bg-surface-container rounded-t-2xl shadow-[0_-8px_30px_rgba(0,0,0,0.3)] border-t border-outline-variant p-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] max-h-dvh overflow-y-auto overscroll-contain"
              @click.stop
            >
              <div class="w-12 h-1 bg-outline-variant rounded-full mx-auto mb-4"></div>

              <h3 class="font-headline-md text-tertiary mb-4 px-2">
                {{ view === 'transfer' ? 'Import & Export' : 'More Actions' }}
              </h3>

              <template v-if="view === 'main'">
              <!-- Sections that don't fit on the tab bar -->
              <nav v-if="store.currentCharacterData" aria-label="More sections" class="grid grid-cols-2 gap-3 px-2 mb-4">
                <router-link
                  v-for="section in moreSections"
                  :key="section.name"
                  :to="{ name: section.name, query: route?.query.id ? { id: route.query.id } : {} }"
                  class="relative flex min-h-12 items-center justify-center gap-2 rounded-xl bg-surface-variant p-3 text-on-surface hover:bg-surface-bright active:scale-95 transition-all duration-200 select-none"
                  :class="{ 'ring-1 ring-tertiary': route?.name === section.name }"
                  :aria-current="route?.name === section.name ? 'page' : undefined"
                  :aria-label="badges[section.name] ? `${section.label} — ${badges[section.name]!.label}` : undefined"
                  @click="close"
                >
                  <span class="material-symbols-outlined text-2xl" aria-hidden="true">{{ section.icon }}</span>
                  <span class="text-sm font-label-md">{{ section.label }}</span>
                  <CompletionBadge v-if="badges[section.name]" :badge="badges[section.name]!" class="absolute -top-1.5 -right-1.5" />
                </router-link>
              </nav>

              <!-- Character Select -->
              <div class="px-2 mb-4">
                <select
                  class="w-full bg-surface-variant border border-outline-variant rounded-xl p-3 text-on-surface font-label-md text-sm focus:border-tertiary focus:ring-1 focus:ring-tertiary appearance-none cursor-pointer"
                  v-model="selectedCharacter"
                >
                  <option
                    v-if="store.currentCharacterData"
                    :value="`${store.sessionName}|${store.currentCharacterData.name}`"
                    disabled
                    class="hidden"
                  >
                    {{ store.currentCharacterData.name }}
                  </option>
                  <option
                    value="new"
                    class="bg-surface-container text-tertiary font-label-md text-sm font-bold"
                  >
                    + New Character
                  </option>
                  <optgroup
                    v-for="group in characterSelectOptions"
                    :key="group.label"
                    :label="group.label"
                    class="bg-surface-container text-on-surface-variant font-label-md text-sm"
                  >
                    <option
                      v-for="char in group.options"
                      :key="char.value"
                      :value="char.value"
                      class="bg-surface-container text-on-surface font-label-md text-sm"
                    >
                      {{ char.text }}
                    </option>
                  </optgroup>
                </select>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <template v-if="store.currentCharacterData">
                <button
                  @click="saveToLibrary"
                  class="col-span-2 flex flex-row items-center justify-center gap-2 p-4 rounded-xl bg-surface-variant hover:bg-surface-bright active:scale-95 text-on-surface transition-all duration-200 ease-out select-none"
                  :title="store.sourceCharacterId ? 'Save a Local Copy' : 'Save to Browser Library'"
                >
                  <span class="material-symbols-outlined text-2xl" aria-hidden="true">{{ store.sourceCharacterId ? 'content_copy' : 'save' }}</span>
                  <span class="text-xs font-label-md">{{ store.sourceCharacterId ? 'Save Local Copy' : 'Save to Library' }}</span>
                </button>

                <button
                  @click="reopenGuide"
                  class="col-span-2 flex flex-row items-center justify-center gap-2 p-4 rounded-xl bg-surface-variant hover:bg-surface-bright active:scale-95 text-on-surface transition-all duration-200 ease-out select-none"
                  title="Reopen creation guide"
                >
                  <span class="material-symbols-outlined text-2xl" aria-hidden="true">auto_fix_high</span>
                  <span class="text-xs font-label-md">Reopen creation guide</span>
                </button>

                <button
                  @click="restartTour"
                  class="col-span-2 flex flex-row items-center justify-center gap-2 p-4 rounded-xl bg-surface-variant hover:bg-surface-bright active:scale-95 text-on-surface transition-all duration-200 ease-out select-none"
                  title="Restart Tour"
                >
                  <span class="material-symbols-outlined text-2xl" aria-hidden="true">tour</span>
                  <span class="text-xs font-label-md">Restart Tour</span>
                </button>

                </template>

                <button
                  ref="firstItemRef"
                  data-testid="more-import-export"
                  @click="openTransfer"
                  class="col-span-2 flex flex-row items-center gap-2 p-4 rounded-xl bg-surface-variant hover:bg-surface-bright active:scale-95 text-on-surface transition-all duration-200 ease-out select-none"
                  title="Import and export character data"
                  aria-haspopup="menu"
                  :aria-expanded="transferOpen"
                  aria-controls="more-transfer-panel"
                >
                  <span class="material-symbols-outlined text-2xl" aria-hidden="true">import_export</span>
                  <span class="text-xs font-label-md flex-1 text-left">Import &amp; Export</span>
                  <span class="material-symbols-outlined text-xl text-on-surface-variant" aria-hidden="true">chevron_right</span>
                </button>

                <button
                  v-if="feedbackStore.isFeedbackAvailable"
                  @click="openFeedback"
                  class="col-span-2 flex flex-row items-center justify-center gap-2 p-4 rounded-xl bg-surface-variant hover:bg-surface-bright active:scale-95 text-on-surface transition-all duration-200 ease-out select-none"
                  title="Give Feedback"
                >
                  <span class="material-symbols-outlined text-2xl" aria-hidden="true">feedback</span>
                  <span class="text-xs font-label-md">Give Feedback</span>
                </button>
              </div>

              <!-- Guild Selector (Discord integration) -->
              <div class="mt-4 px-2">
                <GuildSelector />
              </div>

              <!-- Admin: Manage Server Homebrew -->
              <div v-if="guildStore.isActiveGuildAdmin" class="mt-2 px-2">
                <div class="h-px bg-outline-variant/30 my-2"></div>
                <button
                  @click="openGuildManagement"
                  class="flex items-center gap-3 w-full px-3 py-3 rounded-xl text-tertiary font-label-md text-sm hover:bg-tertiary/10 active:scale-[0.98] transition-all duration-150 ease-out select-none min-h-[44px]"
                  title="Manage Server Homebrew"
                >
                  <span class="material-symbols-outlined text-[1.125rem]" aria-hidden="true">shield</span>
                  Manage Server Homebrew
                </button>
              </div>

              <!-- Auth -->
              <div class="mt-4">
                <AuthButton />
              </div>

              <!-- Share Online: second last option, directly above Print Sheet -->
              <button
                v-if="store.currentCharacterData"
                data-testid="more-share"
                @click="shareCharacter"
                :disabled="!store.isSupabaseReady"
                class="w-full mt-4 flex items-center justify-center gap-2 rounded-xl bg-surface-variant p-4 text-on-surface hover:bg-surface-bright active:scale-95 transition-all duration-200 ease-out select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100"
                title="Share Online"
              >
                <span class="material-symbols-outlined text-2xl" aria-hidden="true">share</span>
                <span class="text-sm font-label-md">Share Online</span>
              </button>

              <!-- Print Sheet: always the last main-menu option -->
              <button
                v-if="store.currentCharacterData"
                data-testid="more-print"
                @click="handlePrint"
                class="w-full mt-4 flex items-center justify-center gap-2 rounded-xl bg-tertiary p-4 text-on-tertiary hover:bg-tertiary-fixed active:scale-95 transition-all duration-200 ease-out select-none"
                title="Print Sheet"
              >
                <span class="material-symbols-outlined text-2xl" aria-hidden="true">print</span>
                <span class="text-sm font-label-md">Print Sheet</span>
              </button>
              </template>

              <!-- Import & Export submenu -->
              <template v-else>
                <div
                  id="more-transfer-panel"
                  ref="transferPanelRef"
                  data-testid="more-transfer-panel"
                  class="flex flex-col gap-3"
                  role="group"
                  aria-label="Import and export"
                >
                  <button
                    data-testid="more-transfer-back"
                    @click="closeTransfer"
                    class="flex min-h-[44px] w-full items-center gap-3 rounded-xl bg-surface-variant px-3 py-3 font-label-md text-sm text-on-surface hover:bg-surface-bright active:scale-[0.98] transition-all duration-150 ease-out select-none"
                  >
                    <span class="material-symbols-outlined text-[1.125rem]" aria-hidden="true">arrow_back</span>
                    Back to More Actions
                  </button>

                  <button
                    @click="openCharacterImport"
                    class="flex min-h-[44px] w-full items-center gap-3 rounded-xl bg-surface-variant px-3 py-3 font-label-md text-sm text-on-surface hover:bg-surface-bright active:scale-[0.98] transition-all duration-150 ease-out select-none"
                    title="Import Character"
                  >
                    <span class="material-symbols-outlined text-[1.125rem]" aria-hidden="true">person_add</span>
                    Import Character
                  </button>

                  <button
                    @click="openImport"
                    class="flex min-h-[44px] w-full items-center gap-3 rounded-xl bg-surface-variant px-3 py-3 font-label-md text-sm text-on-surface hover:bg-surface-bright active:scale-[0.98] transition-all duration-150 ease-out select-none"
                    title="Import spells and feats from 5e.tools JSON"
                  >
                    <span class="material-symbols-outlined text-[1.125rem]" aria-hidden="true">file_upload</span>
                    Import Spells, Feats &amp; Subclasses
                  </button>

                  <button
                    v-if="store.currentCharacterData"
                    @click="exportCharacter"
                    class="flex min-h-[44px] w-full items-center gap-3 rounded-xl bg-surface-variant px-3 py-3 font-label-md text-sm text-on-surface hover:bg-surface-bright active:scale-[0.98] transition-all duration-150 ease-out select-none"
                    title="Export JSON"
                  >
                    <span class="material-symbols-outlined text-[1.125rem]" aria-hidden="true">download</span>
                    Export JSON
                  </button>
                </div>
              </template>

              <button
                @click="close"
                class="w-full mt-4 py-3 rounded-xl bg-surface-bright text-on-surface font-label-md active:scale-95 transition-all duration-200 ease-out select-none min-h-[44px]"
              >
                Cancel
              </button>

              <!-- Legal Links (mobile) -->
              <div class="mt-4 pt-4 border-t border-outline-variant flex justify-center gap-4">
                <router-link
                  :to="{ name: 'terms' }"
                  @click="close"
                  class="inline-flex min-h-11 items-center px-3 text-sm text-on-surface-variant hover:text-on-surface transition-colors font-label-md"
                >
                  Terms
                </router-link>
                <router-link
                  :to="{ name: 'privacy' }"
                  @click="close"
                  class="inline-flex min-h-11 items-center px-3 text-sm text-on-surface-variant hover:text-on-surface transition-colors font-label-md"
                >
                  Privacy
                </router-link>
              </div>
            </div>
          </Transition>
        </div>
      </Transition>
    </Teleport>

    <!-- Guild Management Modal -->
    <GuildManagementModal
      :is-open="showGuildManagement"
      @close="showGuildManagement = false"
    />
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 200ms ease-out;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 250ms cubic-bezier(0.16, 1, 0.3, 1);
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}
</style>