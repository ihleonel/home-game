import type { ReactElement } from 'react'
import type { DeedCardModel, DeedRow } from './deedCard'
import type { MonopolyAction } from './view'

type DeedCardProps = {
  model: DeedCardModel
  /** The purchase actions the server offered, with their prompts verbatim. */
  actions: readonly MonopolyAction[]
  busy: boolean
  onAction: (name: string, value: string | null) => void
}

/** One label-and-value line of the printed card. */
function rowsList(rows: readonly DeedRow[], className: string): ReactElement {
  return (
    <dl className={className}>
      {rows.map((row) => (
        <div className="monopoly-deed-line" key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The purchase action that gets the primary (filled) style. The rest of the
 * offered purchase actions are secondary, so the choice never depends on the
 * prompt text.
 */
const PRIMARY_ACTION = 'buy'

/**
 * The title deed of a space, printed in the normal flow of the controls column
 * above the persistent actions (S5 of the deed dialog). It is not a modal: no
 * overlay, no dialog role, and nothing scrolls inside it.
 *
 * It is a pure function of its props. Every button sends the server's own
 * action name with no value, exactly as the strip does.
 */
export function DeedCard({ model, actions, busy, onAction }: DeedCardProps) {
  const { band } = model
  return (
    <section aria-labelledby="monopoly-deed-name" className="monopoly-deed">
      <div
        className={
          band === null
            ? 'monopoly-deed-band monopoly-deed-band-plain'
            : `monopoly-deed-band monopoly-deed-band-${band.group}`
        }
        aria-hidden="true"
      >
        {band === null ? null : <span className="monopoly-deed-initials">{band.initials}</span>}
      </div>
      <div className="monopoly-deed-head">
        <p className="monopoly-deed-kicker">{model.header}</p>
        <h2 className="monopoly-deed-name" id="monopoly-deed-name">
          {model.name}
        </h2>
        <p className="monopoly-deed-kind">
          {band === null ? model.kindLabel : `${model.kindLabel} · ${band.label}`}
        </p>
        <p className="monopoly-deed-price">
          <span className="monopoly-deed-price-label">Precio</span>
          <span className="monopoly-deed-price-value">{model.price}</span>
        </p>
      </div>
      {rowsList(model.rows, 'monopoly-deed-rows')}
      {rowsList(model.footer, 'monopoly-deed-footer')}
      {model.note === null ? null : <p className="monopoly-deed-note">{model.note}</p>}
      {actions.length === 0 ? null : (
        <div className="monopoly-deed-actions">
          {actions.map((action) => (
            <button
              className={
                action.name === PRIMARY_ACTION
                  ? 'monopoly-action monopoly-deed-action monopoly-deed-action-primary'
                  : 'monopoly-action monopoly-deed-action monopoly-deed-action-secondary'
              }
              disabled={busy}
              key={action.name}
              onClick={() => onAction(action.name, null)}
              type="button"
            >
              {action.prompt}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
