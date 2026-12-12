<script setup lang="ts">
import { useCharacterStore } from '@/stores/character'
import { useProgressionStore } from '@/stores/progression'
import * as DND_RULES from '@/data/rules'
import { formatMod } from '@/domain'
import { useSheetRoll } from '@/composables/useSheetRoll'

const store = useCharacterStore()
const progression = useProgressionStore()
const { rollCheck } = useSheetRoll()

function isProficient(key: string) {
  return store.currentCharacterData.proficiencies.savingThrows.includes(key)
}

function getSaveMod(key: string) {
  const baseMod = progression.abilityMods[key] ?? 0
  const profBonus = isProficient(key) ? progression.profBonus : 0
  return baseMod + profBonus
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <h2
      class="font-headline-md text-headline-md text-primary border-b border-primary-container pb-2"
    >
      Saving Throws
    </h2>
    <p v-if="!store.isEditing" class="font-body-sm text-body-sm text-on-surface-variant md:hidden">Tap a save to roll it.</p>
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 md:gap-[1em]">
      <div
        v-for="[key, name] in Object.entries(DND_RULES.ABILITIES)"
        :key="key"
        class="bg-surface-container border rounded-lg p-2 flex items-center justify-between hover:bg-surface-variant transition-colors group gap-0"
        :class="'border-primary-container'"
      >
        <component
          :is="store.isEditing ? 'div' : 'button'"
          :type="store.isEditing ? undefined : 'button'"
          :aria-label="store.isEditing ? undefined : `Roll ${name} saving throw, ${formatMod(getSaveMod(key))}`"
          class="flex items-center gap-2 flex-1 min-h-12 text-left rounded-lg select-none"
          @click="!store.isEditing && rollCheck(`${name} save`, getSaveMod(key))"
        >
          <div
            class="w-12 h-12 rounded bg-surface-dim border flex items-center justify-center font-headline-md text-headline-md transition-colors"
            :class="
              isProficient(key)
                ? 'text-tertiary border-tertiary/50'
                : 'text-on-surface-variant border-outline-variant'
            "
          >
            {{ formatMod(getSaveMod(key)) }}
          </div>
          <div>
            <h3 class="font-label-md text-label-md text-on-background leading-normal">
              {{ name }}
              <span
                v-if="isProficient(key)"
                class="ml-1 text-label-sm uppercase tracking-wider text-tertiary"
              >
                (Granted)
              </span>
            </h3>
            <span class="text-label-sm uppercase tracking-wider text-on-surface-variant">{{
              key.toUpperCase()
            }}</span>
          </div>
        </component>
        <span
          v-if="isProficient(key)"
          data-testid="save-proficiency"
          class="flex h-11 w-11 shrink-0 items-center justify-center text-tertiary"
          :title="`${name} saving throw proficiency — granted by your class or features`"
        >
          <span class="material-symbols-outlined text-xl" aria-hidden="true">check_circle</span>
          <span class="sr-only">{{ name }} saving throw proficiency</span>
        </span>
        <span
          v-else
          data-testid="save-proficiency"
          class="flex h-11 w-11 shrink-0 items-center justify-center text-on-surface-variant/40"
          aria-hidden="true"
        >
          <span class="material-symbols-outlined text-xl">circle</span>
        </span>
      </div>
    </div>
  </section>
</template>
