/**
 * The action lists and option labels both readers share.
 *
 * The panel's strip, its property cards and the console's actions plate must
 * agree on which actions they skip, which options belong to a property, and how
 * an option is priced and spelled (S7 of ``monopoly-full-3d.md``). Pure and
 * free of React so the console model runs in Node as well.
 */

import { BOARD_SIZE, isPurchasable, spaceAt } from './board'
import {
  HOTEL_LEVEL,
  MAX_HOUSE_LEVEL,
  deedFor,
  developmentCost,
  mortgageLiftCost,
  mortgageValue,
  sellBack,
} from './deeds'
import type { Deed } from './deeds'
import { formatMoney } from './display'
import type { MonopolyAction } from './view'

/**
 * The actions another block of the panel draws, so the strip never draws them.
 *
 * The three answers to an offer have offer ids as options, so an offer's terms
 * are the only place they make sense, and ``confirm_card`` belongs to the card
 * dialog (S5 of ``monopoly-card-modal.md``): the strip is what stays on screen
 * in every view, and a second accept next to the dialog would offer the same
 * submission twice. They are never freeform, so they would otherwise be drawn.
 */
export const PANEL_OWNED_ACTIONS = new Set(['accept', 'reject', 'withdraw', 'confirm_card'])

/**
 * The four actions that act on one property, and therefore belong on its card
 * (S14 of ``monopoly-view-switcher.md``).
 *
 * They are named here so the strip and the card agree on which options are the
 * card's business, and so a fifth one cannot be added to one side only.
 */
export const PROPERTY_ACTIONS = new Set(['build', 'sell', 'mortgage', 'unmortgage'])

/** The board index an option carries, or ``null`` when it is not one. */
export function optionIndex(option: string): number | null {
  if (!/^\d+$/.test(option)) return null
  const index = Number(option)
  if (!Number.isInteger(index) || index < 0 || index >= BOARD_SIZE) return null
  return index
}

/**
 * The cash one more level costs a street, whatever its current level (S3/S5).
 *
 * A house and a hotel cost the same ``houseCost``, so the price of the next
 * level is the difference between the property's development value now and one
 * level up. It is deliberately not the property's *total* value, and it never
 * guesses house versus hotel: the server does not publish that per option and
 * the client does not recompute the rule.
 */
export function buildPrice(deed: Deed, level: number): number {
  const current = Math.min(level, MAX_HOUSE_LEVEL)
  const next = Math.min(current + 1, HOTEL_LEVEL)
  return developmentCost(deed, next) - developmentCost(deed, current)
}

/**
 * The label of one build or sell option (S11).
 *
 * These two actions' options are board indexes, so they are resolved through
 * the panel's own copy of the board data (``spaceAt``, ``deedFor``) instead of
 * printed raw. The prompt stays the server's verb. An option that is not a
 * street index falls back to the generic ``prompt: option`` so a malformed
 * payload degrades to a button, not a crashed screen.
 */
export function optionLabel(
  action: MonopolyAction,
  option: string,
  buildings: Record<string, number>,
): string {
  const index = optionIndex(option)
  if (index === null) return `${action.prompt}: ${option}`
  const space = spaceAt(index)
  if (!isPurchasable(space)) return `${action.prompt}: ${option}`
  if (action.name === 'mortgage') {
    return `${action.prompt} en ${space.name} · +${formatMoney(mortgageValue(index))}`
  }
  if (action.name === 'unmortgage') {
    return `${action.prompt} en ${space.name} · −${formatMoney(mortgageLiftCost(index))}`
  }
  if (space.kind !== 'street') return `${action.prompt}: ${option}`
  if (action.name === 'build') {
    const level: number = buildings[String(index)] ?? 0
    return `${action.prompt} en ${space.name} · ${formatMoney(buildPrice(deedFor(index), level))}`
  }
  if (action.name === 'sell') {
    return `${action.prompt} en ${space.name} · +${formatMoney(sellBack(deedFor(index)))}`
  }
  return `${action.prompt}: ${option}`
}
