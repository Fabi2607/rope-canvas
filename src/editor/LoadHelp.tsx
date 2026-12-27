import { useEffect, useRef } from 'react'
import { EFFICIENCY } from '../simulation/network'

/** What the simulation does not reckon with: in the panel, and in the explanation. */
export const LeftOut = () => (
  <ul>
    <li>Friction is an estimate from usual values for pulleys, carabiners and edges. Without a pull entered it helps to hold the load, as it does once the ropes have stretched under it.</li>
    <li>Rope rubbing along rock, and loads rubbing or knocking against it.</li>
    <li>Falls, jerks and swinging: these can be many times higher.</li>
    <li>The weight of ropes and hardware.</li>
    <li>The loss of strength in knots, and the strength of any part.</li>
    <li>Depth: everything hangs in the plane of the drawing, in its proportions.</li>
    <li>A rope’s own curve: its stretch follows from its label, and flattens with the force as in typical ropes. Measured ropes were up to about a quarter off.</li>
    <li>Knots that tighten, and the longer stretch of rope that is new or wet.</li>
  </ul>
)

const FRICTION: [string, number][] = [['Trolley', EFFICIENCY.trolley], ['Pulley', EFFICIENCY.pulley], ['Edge roller', EFFICIENCY.roller], ['Carabiner', EFFICIENCY.connector], ['Descender or rope grab that lets rope run', EFFICIENCY.device], ['Rock edge, tree or rock with rope round it', EFFICIENCY.edge]]

/** Explains the method in the app. The equations in full, and how well they are solved, are in `docs/simulation.md`. */
export function LoadHelp({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="designs load-help" aria-label="How the simulation works" onClose={onClose}>
      <div className="dialog-top">
        <h1>How the simulation works</h1>
        <button className="close" onClick={() => ref.current!.close()}>Close</button>
      </div>
      <div className="dialog-body" tabIndex={0} role="region" aria-label="Explanation">
        <p>The simulation looks for the positions at which all forces in your drawing balance, and shows the forces there. It is an estimate, and does not say whether a system is safe.</p>

        <h2>What it makes of the drawing</h2>
        <ul>
          <li><b>Gear</b> is rigid. It can move and turn, unless it stands firm like an anchor. Parts clipped into each other are joined there.</li>
          <li><b>Ropes</b> only pull. They run straight from one point that holds or turns them to the next.</li>
          <li><b>Weight</b> comes from people and loads. 100 kg pull down with 0.98 kN.</li>
          <li><b>Proportions count.</b> The forces follow from the angles as drawn, so draw them as they will be.</li>
        </ul>

        <h2>What the labels say</h2>
        <ul>
          <li><b>Arrows</b> show the pull on what stands firm: anchors, people on the ground, and edges.</li>
          <li><b>Light labels on ropes</b> give the tension there.</li>
          <li><b>Dark labels</b> give the force through a device or connector: the largest at any of its attachment points. On a pulley, this is what pulls on its eye.</li>
          <li><b>You choose what is shown</b> under “Forces shown”. Click an item to always or never show its force.</li>
        </ul>

        <h2>Stretch</h2>
        <p>Rope gets longer under load, and stiffer the harder it is pulled. All ropes follow one typical curve, scaled by the elongation on their label. Stretch decides how ropes or anchors share a load, and how far a line sags.</p>

        <h2>Friction</h2>
        <p>Where rope turns around something, part of its tension is lost. The efficiency says how much is left after half a turn. With less of a turn, less is lost.</p>
        <table>
          <thead><tr><th>Usual values</th><th>Efficiency</th></tr></thead>
          <tbody>{FRICTION.map(([name, left]) => <tr key={name}><td>{name}</td><td>{left} %</td></tr>)}</tbody>
        </table>
        <p>Friction works against the way rope wants to run. It helps whoever holds a load, and hinders whoever raises it. In between nothing moves. A progress capture lets rope run one way and stops it the other way.</p>

        <h2>The steps of the calculation</h2>
        <ol>
          <li><b>Tighten.</b> A rope with a line tension is pulled to it on its anchors, with nothing weighing on it. Slings stretch and gear lines up with the pull, and the line still has the tension you entered.</li>
          <li><b>Hang.</b> All hands hold. The system settles where its energy is least, as a real one does.</li>
          <li><b>Load.</b> Friction is added, as if the full load came on once and slowly.</li>
          <li><b>Pull.</b> All pulls you entered act together. A pull of 0 lets go.</li>
          <li><b>Follow.</b> If something moves, the calculation follows it in small steps. Swinging and bouncing are left out.</li>
        </ol>
        <p>This ends in one of three ways:</p>
        <ul>
          <li><b>The loads stay where they are.</b></li>
          <li><b>Loads go a short way and rest again.</b> They are shown at their new place.</li>
          <li><b>Loads set off.</b> They are shown a little way on, once they speed up evenly. The wide arrows show the force that is left over on each load. Divided by its mass, that gives its acceleration.</li>
        </ul>

        <h2>Two examples to check by hand</h2>
        <p><b>3:1 haul, 100 kg, pulleys with 90 %.</b> The three strands at the load carry the pull P, then 0.9 P, then 0.81 P. Raising it takes more than 0.98 ÷ (1 + 0.9 + 0.81) = 0.36 kN. When the load is let down, friction helps, and it sinks below 0.29 kN. In between it stays.</p>
        <p><b>Line with 100 kg in the middle.</b> Each side carries weight ÷ (2 × sin of its angle below level). That is 0.98 kN at 30°, 2.8 kN at 10° and 5.6 kN at 5°. The flatter the line, the more a small error in the drawing matters.</p>

        <h2>The mathematics in short</h2>
        <p><b>Unknowns.</b> For each piece of gear its shift <i>d</i> and its turn, and for each place that rope passes the length <i>s</i> that slips through. Each stretch of rope between two such places has one tension <i>T</i>.</p>
        <p><b>Stretch</b> in per cent, where <i>ε</i><sub>1</sub> is the stretch at 1 kN and <i>b</i> = 0.12 per kN:</p>
        <p className="formula"><i>ε</i>(<i>T</i>) = <i>ε</i><sub>1</sub> (1 + <i>b</i>) <i>T</i> ÷ (1 + <i>b</i> <i>T</i>)</p>
        <p><b>Friction</b> follows the capstan equation. With the efficiency <i>η</i><sub>180</sub> for half a turn, rope that turns by the angle <i>θ</i> keeps the share <i>η</i>. It does not slip while the tensions on both sides stay within these limits:</p>
        <p className="formula"><i>η</i> = <i>η</i><sub>180</sub><sup><i>θ</i> ÷ 180°</sup> <span><i>η</i> <i>T</i><sub>1</sub> ≤ <i>T</i><sub>2</sub> ≤ <i>T</i><sub>1</sub> ÷ <i>η</i></span></p>
        <p>A progress capture has only one of the two limits.</p>
        <p><b>Each step</b> is an implicit step in time from rest (backward Euler). It ends where this sum is least, for all gear and ropes at once:</p>
        <p className="formula">Σ <i>W</i> <i>d</i>² ÷ 2<i>δ</i> − Σ <i>W</i> <i>d</i><sub>down</sub> + Σ <i>U</i> + Σ <i>D</i></p>
        <p>These are the inertia of the weights <i>W</i>, the work of the weights, the work <i>U</i> of stretching the ropes, and the work <i>D</i> against friction. Stiff springs hold joined parts together. The length <i>δ</i> = <i>g</i> <i>h</i>² stands for the time <i>h</i> of the step.</p>
        <p><b>What is left over</b> on a load is the force that drives it, and gives its acceleration:</p>
        <p className="formula"><i>F</i> = <i>W</i> <i>d</i> ÷ <i>δ</i> <span><i>a</i> = <i>g</i> <i>d</i> ÷ <i>δ</i></span></p>
        <p>Less than 1 % of the weight counts as rest. The steps are repeated, each from rest, until nothing moves or the force that drives each load stays the same.</p>
        <p><b>Solving.</b> The least sum is found with Newton’s method, with damping and a line search. The limits of friction depend on the tensions, so both are worked out in turn until they agree. If they do not, no forces are shown.</p>

        <h2>How exact it is</h2>
        <p>The equations are solved far more exactly than anyone knows their inputs: loads at rest and simple hauls agree with calculations by hand to about 0.001 kN. Loads that set off are up to a few per cent off.</p>
        <p>A real system can differ much more. It has not been compared with measurements on whole systems. These matter most:</p>
        <ul>
          <li><b>Friction.</b> If the pulleys of a 3:1 have 85 % instead of 90 %, it takes 5 % more to raise the load. Carabiners and rock edges are less certain still.</li>
          <li><b>How it was loaded.</b> At rest, friction can hold with different tensions on its two sides. The simulation shows one of them.</li>
          <li><b>Stretch and flat lines.</b> See above.</li>
        </ul>
        <p>So use it to compare arrangements and to see where the large forces are.</p>

        <h2>What is left out</h2>
        <LeftOut />
      </div>
    </dialog>
  )
}
