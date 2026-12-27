# How the simulation works

This describes the physics and mathematics of the load view (`src/simulation`), how accurate it is, and what it cannot do. It estimates forces. It does not say whether a system is safe.

| File | Part |
|---|---|
| `network.ts` | reads a drawing as bodies, joints and ropes (section 1) |
| `model/stretch.ts` | how rope stretches (section 2) |
| `solve.ts` | where the system hangs while all hands hold (section 4) |
| `moment.ts` | friction, pulls, captures and motion (sections 3, 5 and 6) |
| `loads.ts` | turns the result into forces on anchors, gear and ropes (section 7) |

Forces are in kN and lengths in units of the drawing. In the drawing y points down, so weight acts in the direction of $+y$. $W = mg$ with $g = 9.81\ \mathrm{m/s^2}$; 100 kg weigh 0.981 kN.

## 1. The model

The drawing is taken as a flat system in its own proportions.

- **Bodies.** Each piece of gear is rigid, with three unknowns: a shift $(x, y)$ and a turn $\varphi$ about the middle of what holds it. Only people and loads have weight, unless the author enters one for other gear. Anchors, people on the ground and edge rollers are fixed, unless told otherwise. A bag that a rope ends in stands on the ground, unless something holds its handle.
- **Joints.** Ports that lie on each other are pinned together. They pass on a force and no torque.
- **Ropes.** A rope is cut into *runs* at everything that grips it (knots, descenders, rope grabs, hands). A run has a fixed unstretched length. It passes over *passes* (pulleys, carabiners, rock edges), which divide it into *stretches*. Each stretch is straight and has one tension $T_k \ge 0$. Rope has no weight and no bending stiffness, and cannot push.
- **Hands.** A hand holds its end of the rope where it is drawn, or pulls with a given force $P$. $P = 0$ is letting go.

## 2. How rope stretches

Rope gets stiffer the harder it is pulled. Its elongation in per cent at tension $T$ is

$$\varepsilon(T) = \frac{a\,T}{1 + bT}, \qquad a = \varepsilon_1 (1 + b), \qquad b = 0.12\ \mathrm{kN^{-1}}$$

$\varepsilon_1$ is the elongation at 1 kN, the only number that tells one rope from another. $b$ was fitted to published slow pulls of static, low-stretch and dynamic ropes. Beyond 20 kN the curve goes on as a straight line. Turned round, with the work done to get there:

$$T(\varepsilon) = \frac{\varepsilon}{a - b\varepsilon}, \qquad w(\varepsilon) = \int_0^{\varepsilon} T\,\mathrm{d}\varepsilon' = \frac{a}{b^2}\left(-x - \ln(1 - x)\right), \quad x = \frac{b\varepsilon}{a}$$

For $\varepsilon \le 0$ both are zero: slack rope carries nothing. The static elongation on a label is a difference between two points of this curve (50 to 150 kg for semi-static rope, 5 to 80 kg for dynamic rope), from which $\varepsilon_1$ follows.

## 3. Friction and captures

What is entered for a pulley, carabiner or edge is its efficiency $\eta_{180}$: the share of the tension left after the rope has turned back by half a turn. For another angle $\theta$ (in radians, between the directions of the rope before and after)

$$\eta(\theta) = \eta_{180}^{\ \theta/\pi}$$

This is the capstan equation $T_1 = T_2\,e^{-\mu\theta}$ with $\mu = -\ln(\eta_{180})/\pi$.

| Usual value | $\eta_{180}$ | $\mu$ |
|---|---|---|
| Trolley | 0.95 | 0.016 |
| Pulley | 0.90 | 0.034 |
| Edge roller | 0.85 | 0.052 |
| Carabiner and other gear | 0.55 | 0.19 |
| Descender or rope grab that is set to let rope run | 0.50 | 0.22 |
| Rock edge, or a tree or rock that rope goes round | 0.40 | 0.29 |

At a pass between the tensions $T_k$ and $T_{k+1}$, friction takes up the difference $f_k = T_{k+1} - T_k$, but no more than

$$-(1 - \eta)\,T_k \;\le\; f_k \;\le\; (1 - \eta)\,T_{k+1} \qquad\Longleftrightarrow\qquad \eta\,T_k \le T_{k+1} \le T_k / \eta$$

With $\sigma_k$ for the length of rope that slips through towards the last end, there are three states:

- **stick**: $f_k$ lies inside the limits and $\sigma_k = 0$;
- **slip towards the last end**, $\sigma_k > 0$: $T_k = \eta\,T_{k+1}$;
- **slip towards the first end**, $\sigma_k < 0$: $T_{k+1} = \eta\,T_k$.

A **progress capture** that lets rope run towards the last end has no lower limit on $f_k$: it takes whatever is needed so that $\sigma_k \ge 0$. The other way round it has no upper limit. Where the direction is not known, it has neither. In the free direction it has the friction of its wheel.

## 4. Where the system hangs

`settle` finds the state of least energy with all hands holding and without friction:

$$\min_{q}\; \sum_{\text{runs}} \frac{L_r}{100}\, w_r\!\left(100\,\frac{\ell_r(q) - L_r}{L_r}\right) \;-\; \sum_{\text{bodies}} W_i\, y_i(q) \qquad\text{so that the two sides of each joint meet}$$

$q$ holds the shifts and turns, $\ell_r$ is the length of the run's way and $L_r$ its unstretched length. Joints are kept by an augmented Lagrangian: a soft spring, plus a force that is corrected each round until the gap is below 0.002 units. The minimum is found with Newton's method, damped and with limited step length, since the drawing may be far from balance. It ends when no force is out of balance by more than $10^{-7}$ kN, or by less than $10^{-5}$ kN and no longer improving: gear without weight on slack ropes has no definite place, and can keep moving with next to no force on it.

Without friction some systems have no resting place nearby, such as an uneven counterweight or a trolley on a slope. Where more than about 60 units of rope would run past something, the rope is held there in this part only (`poseOf`). The pose is just the starting point: the next part sets that rope free again.

## 5. One step in time

What happens when hands pull or let go is found with implicit steps in time, each from rest, for all bodies and ropes at once. This is an established method for systems with one-sided contact and dry friction (implicit time-stepping, after Moreau).

For a body of mass $m$ under the force $F$, one implicit Euler step $h$ from rest gives a shift $d$ with $m\,d/h^2 = F(q + d)$. With $\delta = g h^2$, twice the distance of free fall in the time $h$, this reads

$$\frac{W}{\delta}\,d = F(q + d)$$

The step is therefore set by a length and not by a time: $\delta = 2$ units for the first one. The equation is the condition for the least value of

$$\Phi(d, \sigma) = \sum_i \left[\frac{W_i}{2\delta}\left(|d_i|^2 + R^2\varphi_i^2\right) - W_i\,d_{i,y}\right] + \sum_{\text{joints}} \frac{K}{2}\,|\text{gap}|^2 + \sum_{\text{stretches}} U_k(e_k) + \sum_{\text{passes}} D_k(\sigma_k)$$

- **Inertia.** Turning counts as motion at the radius $R = 20$ units. Gear without weight gets the inertia of $10^{-5}$ kN, so that it has a definite place.
- **Joints** are stiff springs here, $K = 2 \cdot 10^4$ kN per unit.
- **Rope.** $U_k$ is the work of section 2 as a function of the elongation $e_k$ in units of length,

  $$e_k = e_k^0 + \Delta\ell_k + \sigma_k - \sigma_{k-1}$$

  where $e_k^0$ is the elongation at the start and $\Delta\ell_k$ the change in length of its way. The derivative of $U_k$ with respect to $\Delta\ell_k$ is the tension. In a stretch held by a hand that pulls, the tension is $P$ whatever its length. Ropes stretch here as they really do. That matters: a tight line sags further under a pull from the side, and its tension hardly grows. If ropes were taken as stiffer in the step, the line could not give way, and its tension would grow with the pull.
- **Friction.** $D_k$ is the work against friction. Its slope is $f_k$, which rises with slip from its value at the start of the step to the limit of section 3 within $10^{-3}$ units, and then stays there. Setting $\partial\Phi/\partial\sigma_k = 0$ gives $T_{k+1} - T_k = f_k$. For a capture the limit on the stopped side is infinite.

The friction limits depend on tensions that depend on friction. They are kept fixed while $\Phi$ is minimised, then worked out again from the new tensions, until no limit changes by more than $10^{-4}$ kN.

**What sets off.** The force that is left over on a load, and its acceleration, follow from its shift:

$$F_i = W_i\,\frac{d_i}{\delta}, \qquad a_i = g\,\frac{|d_i|}{\delta}$$

Less than 1 % of the load's weight counts as rest.

### Solving it

Each minimisation uses Newton's method with the exact second derivatives, Levenberg damping, a Cholesky factorisation in scaled unknowns and a backtracking line search. It ends when no force is out of balance by more than $10^{-8}$ kN. Where rounding prevents that, it accepts $10^{-6}$ and at worst $10^{-4}$ kN. The kink where rope starts to slip is first softened a thousandfold and then sharpened.

With fixed friction limits and without turning bodies, $\Phi$ is convex, so there is a single minimum. Turning bodies and changing limits take that guarantee away. If the rounds do not converge, the app says that it found no balance and shows no forces.

## 6. The order of steps

1. **Tighten.** Only for ropes with a line tension $T_0$. It is the tension on the finished anchors, before anything weighs on the line. The pose of section 4 is worked out without any weights, with each such run pulling with $T_0$ whatever its length. Slings stretch and gear lines up with the pull, so the way $\ell$ of the line gets shorter than drawn. Its unstretched length is then $\ell / (1 + \varepsilon(T_0)/100)$ (`tightened`). Where nothing holds against the line and an end runs off by more than 60 units, and for rope between two pieces of joined gear, such as the tail of a line, the length follows from the line as drawn.
2. **Hang.** The pose of section 4.
3. **Load.** Steps without pulls until nothing moves. Friction starts from the rope as it lies under a twentieth of the weight, when all gear hangs straight and each run is equally tight all along (`rigged`). In these steps it depends on how far rope has slipped since then in all, as if the full load came on in one go. Rope that ran towards the load as it stretched leaves friction that helps to hold it.
4. **Pull.** All pulls together, from the tensions and friction of part 3. From here on friction carries over from step to step, and loads marked as stuck are fixed.
5. **Follow.** The step is repeated, each time from rest, with $\delta$ chosen so that the fastest load goes about 6 units (`follow`).
   - Motion dies out: the system came to rest nearby and is shown there. A last long step uses up what force is left over.
   - A load goes further than 60 units: it sets off, and is shown once its motion is *even*.

Without pulls that were entered, parts 4 and 5 follow what the system does by itself.

### Why the first moment is not shown

Gear without weight cannot resist a force. When a rope pulls a trolley from which a load hangs on a cord, the trolley runs ahead at once, until the cord slants enough to hold it back. In that moment the load is jerked along the cord and the line is pulled far tighter. When the rope is let go, the trolley runs off, the cord goes slack, and the load falls freely until it is tight again. Both are real, but last only until the cord has found its new angle.

After that, all parts speed up together. In this motion the acceleration $a_i$ of each load is steady, and the system is in balance once the inertia is counted as a force (d'Alembert):

$$F_i(q) - m_i\,a_i = 0$$

Repeating the step from rest leads there. As speed is dropped each time, the steps solve

$$\frac{W_i}{c}\,\dot q_i = F_i(q)$$

which is motion through something thick, with a resistance in proportion to each mass ($c$ only sets the scale of time). Swinging and stretching die out in it. Once the parts move along together, the shift per step is steady, and $F_i = W_i\,d_i/\delta$ is the same condition as above, with $a_i = g\,d_i/\delta$. So this gives the steady acceleration without knowing which parts belong together.

Motion counts as even once the driving force of each load changes by no more than 1 % of its weight from step to step, for the next 30 units. The first such state is shown. The distance is needed because free fall on a slack cord is even as well, until the cord is tight. Where the motion is still not even after 120 units, the state after the last uneven step is shown.

## 7. From tensions to forces

The force on an anchor, edge or hand is the vector sum of the rope tensions and joint forces that act on it. The force through a piece of gear is the largest at any of its ports. The drawing shows it as a dark label where the author asks for it (`throughOf` in `draw/Forces.tsx`); which kinds show is chosen in the view or in the figure (`model/forces.ts`), and `load.label` on an item overrides that. The upward forces of all firm points together equal the weight of the loads, less what sets loads moving.

## 8. Cases by hand

**3:1 haul with two pulleys of efficiency $\eta$.** The load is raised when

$$P > \frac{W}{1 + \eta + \eta^2}, \qquad\text{and goes down when}\qquad P < \frac{W}{1 + \eta^{-1} + \eta^{-2}}$$

In between, friction holds it. For 100 kg and $\eta = 0.9$ that is from 0.293 to 0.362 kN.

**Counterweight over one pulley**, $\eta m_1 > m_2$:

$$a = g\,\frac{\eta m_1 - m_2}{\eta m_1 + m_2}$$

For 100 and 60 kg and $\eta = 0.9$ that is 1.96 m/s². Without friction it is $g/4$.

**Load on a cord below a trolley**, on a tight line at the angle $\beta$ without friction, pulled along the line with $P$. In even motion:

$$F = P - W\sin\beta \ \text{ along the line}, \qquad T_{\text{cord}} = \sqrt{P^2 + (W\cos\beta)^2}$$

The length of the cord does not matter, and the line carries $W\cos\beta$ across it at rest as in motion.

**Pull from the side on a line.** A line with a load $W$ that is pulled down with $P$ has the same tension as one that carries $W + P$.

## 9. Accuracy

Two things have to be kept apart: how well the equations are solved, and how well they describe a real system. The second is far less accurate.

### The solution of the equations

Measured in December 2026 with the values above.

| Check | Largest error |
|---|---|
| Net force on a load, against nine cases by hand (single rope and 3:1, with and without friction) | 0.0008 kN |
| Acceleration of a counterweight, with and without friction | 0.6 % |
| Load on a cord below a trolley: driving force | 4 % of pull and weight together |
| The same: tension of the cord | 3 % of pull and weight together |
| Tight line pulled from the side, against the same weight | 0.002 kN |
| Pull at which a load starts to move | 1 % of the load, from the 1 % that counts as rest |
| Upward forces against weight, over all drawings | 0.007 kN |

What remains in the cases with a trolley and a counterweight is the end of the settling, as the first even state is shown.

The constants of the method were also changed, in 145 situations: every step of 30 drawings of ours, with every loaded hand holding, letting go, and pulling with half, one and a half times and three times its force. Every one was solved.

| Changed | Largest difference in any force |
|---|---|
| $\delta$ of the first step halved or doubled | 0.007 kN |
| Further steps half as long | 0.006 kN |
| Slip that brings up friction, three times more or less | below 0.001 kN |
| Weight at which friction starts, 2 to 10 % instead of 5 % | 0.006 kN |

None of these changed any situation between rest and motion. Longer steps are too coarse: at 10 units instead of 6, two situations changed between rest and motion and one force differed by 1.3 kN, all with three times the holding force.

### Against a real system

These come from the inputs, and no solver can remove them. The simulation has not been compared with load cell measurements on whole systems.

- **Webbing** is taken to stretch 2 % at 1 kN, along the same curve. That is an assumption for nylon, not a measurement. Dyneema webbing is taken at half of it, as one maker's pull test of sewn slings showed about that ratio.
- **Dyneema and aramid cord** are estimates too, as makers give no stretch for them: about 1 % (Dyneema) and 1.2 % (aramid) at 30 % of the breaking strength are usual for these fibres. For a 5 mm Dyneema cord that breaks at about 11 kN and a 5.5 mm aramid cord at 15 to 20 kN, that makes 0.4 % and 0.35 % at 1 kN. New cord stretches more at first, until its braid has settled.
- **Friction** is usually the largest unknown. The usual values are estimates, and real ones change with rope, diameter, dirt, water and load. In the 3:1 above, 0.05 more or less in $\eta$ changes the pull needed by about 5 %. At carabiners and rock edges the uncertainty is greater.
- **Friction at rest has no single answer.** Any ratio of tensions between $\eta$ and $1/\eta$ is a balance, and which one a real system has depends on how it was loaded. The app assumes that it was rigged as drawn and then loaded once. For a carabiner with $\eta = 0.55$ the real tension on the holding side may be anywhere from 0.55 to 1.8 times that of the other.
- **Rope stretch.** Measured ropes were up to about a quarter off the common curve. This matters little where balance alone fixes the forces, and directly where ropes or anchors share a load, or a line is tensioned.
- **Flat angles.** A line with a load in its middle that hangs at the angle $\alpha$ below level carries $T = W/(2\sin\alpha)$. At 5°, one degree less makes that 25 % more. So tensioned lines and wide slings are only as good as the proportions of the drawing and the stretch entered.

As a rule: figures to two digits, as the app shows them, are precise for the drawing. For the real system they are an estimate, good for comparing arrangements and for seeing where the large forces are.

## 10. Limitations

**Left out of the model**
- Falls, jerks, swinging and shock loads. They can be many times higher than what is shown.
- Speed. A load that sets off is shown as it speeds up, not in hauling or lowering at a steady pace.
- The jerk and the swinging as a load sets off (section 6). For a moment ropes can carry far more, or nothing.
- The overshoot when a load comes on suddenly. An elastic rope can then carry up to twice the force at rest, for a short time.
- The weight of ropes, and of hardware unless it is entered.
- Rope along rock, except at points of the rope drawn on an edge. Loads rubbing or knocking against rock.
- Depth: everything lies in the plane of the drawing.
- Knots: that they tighten, slip and weaken rope. Devices that slip at a certain force.
- Creep, moisture, age, and the difference between loading and unloading a rope.
- The strength of any part.

**Consequences of the method**
- Friction is the same whether rope rests or runs, and does not depend on speed.
- The angle at each pass is taken at the start of a step.
- Pulls act in the direction of the drawn rope end, which stays where it is.
- A load that sets off is shown a little way from where it starts, usually less than 60 units.
- Friction at rest starts from one assumed way of loading (section 6, part 3).
- The wheel of a pulley is a point: rope runs through its centre, and the size of the wheel does not count.
- Turning gear has a made-up moment of inertia. This affects how gear without balance begins to turn, not where it rests.
- The limit of 60 units between "comes to rest nearby" and "sets off" is a choice for the display and has no physical meaning.
- Time grows with the cube of the number of unknowns. Most drawings take about a millisecond; the largest example takes about 0.05 s.

## 11. How it is checked

`src/simulation/moment.test.ts` and `loads.test.ts` hold the cases worked out by hand. `moment.test.ts` also tries pulls on every example, as the content packs do on theirs (`checkPulls`), and checks what must hold in any system: a balance is found, the forces add up to the weight, no load drifts far away, and no pass takes more than its friction allows. If the method or its constants change, measure the tables in section 9 again.
