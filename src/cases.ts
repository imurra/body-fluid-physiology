import { Event, fluid } from './engine';

export type Vol = 'dry' | 'euvolemic' | 'wet';
export type Danger = 'brain' | 'circulation' | 'both' | 'neither';
// Net renal effect: corrects the disturbance; responds to a real physiologic signal but worsens the disorder; causes or sustains it
export type Role = 'compensatory' | 'maladaptive' | 'driver';
export type Need = 'in' | 'none' | 'out';
export type Grade = 'best' | 'ok' | 'harmful';
export type FluidId = 'ns' | 'lr' | 'd5w' | 'hts' | 'restrict' | 'loop';

const iso = (L: number): Event => ({ water: L, salt: 280 * L, glu: 5 * L });

export const FLUIDS: Record<FluidId, { name: string; detail: string; event: Event }> = {
  ns: { name: '0.9% saline, 1 L', detail: 'Na⁺ 154', event: fluid(1, 308) },
  lr: { name: "Lactated Ringer's, 1 L", detail: 'Na⁺ 130', event: fluid(1, 273) },
  d5w: { name: 'D5W, 1 L', detail: 'free water once glucose is used', event: fluid(1, 0) },
  hts: { name: '3% saline, 150 mL bolus', detail: 'Na⁺ 513 · emergency bolus only; too fast a rise risks osmotic demyelination', event: fluid(0.15, 1026) },
  restrict: { name: 'Fluid restriction', detail: '≈1 L less free water', event: fluid(-1, 0) },
  loop: { name: 'Loop diuretic', detail: '≈1.5 L urine, Na⁺ 70', event: fluid(-1.5, 140) },
};

// A causal chain link: a string, or an array of links that happen at the same time (any order accepted).
export type Link = string | string[];

export type Case = {
  id: string;
  title: string;
  story: string;
  // The diagnosis is given; the task is the fluid physiology, not the diagnosis
  dx: string;
  // Other results that support the diagnosis or the exam findings
  tests?: string[];
  testsVolume?: boolean;                             // highlight the tests in the ECF volume step (they bear on volume)
  symptoms?: string;                                 // symptoms row, kept separate from mental status
  danger: { brain: string; circulation: string };   // mental status; vital signs
  affectedNote: string;                              // feedback for 'What is affected?'
  brainShort: string;                                // brain status for the summary, from the mental status
  exam: string[];
  volume: Vol; volumeAlso?: Vol[]; volumeNote: string;
  events: Event[];
  osmNote: string;                                   // case-specific line after the step 3 calculation
  icfNote: string;
  brainNote: string;
  urine: { osm: number; na: number; extra?: string };
  water: 'holding' | 'losing'; salt: 'holding' | 'losing';
  waterNote: string; saltNote: string;
  kidneyRole: Role; roleNote: string;
  // Causal chain, in order (kept as data; the ordering task was removed Nov 2026)
  chain: Link[];
  debrief: { who: string; what: string; findings: string; affected: string };
  // What is affected: circulation, brain, both or neither
  dangerKey: Danger; dangerAlso?: Danger[];
  // Treatment data kept from the earlier version; not shown (treatment is not taught)
  needEcf: Need; needCells: Need; needNote: string;
  adhUosm?: number;
  safety: string;
  specialist?: boolean;
  grades: Partial<Record<FluidId, [Grade, string]>>;
};

export const CASES: Case[] = [
  {
    id: 'diarrhea',
    title: "Acute watery diarrhea",
    story: "A 34-year-old has had 3 days of profuse watery diarrhea after travel and becomes light-headed when standing.",
    dx: "Acute infectious diarrhea.",
    tests: ["Stool: watery, no blood"],
    danger: {"brain": "Alert and oriented.", "circulation": "HR 118, BP 96/60."},
    affectedNote: "Circulation is affected. Tachycardia (HR 118), hypotension (BP 96/60) and light-headedness on standing indicate impaired effective circulation. The patient is alert and oriented, so there is no evidence of neurologic dysfunction.",
    brainShort: "not affected (alert and oriented)",
    exam: ["Orthostatic: BP falls 22/12 mm Hg, HR rises 30/min", "Flat neck veins", "Dry mucous membranes", "No edema"],
    volume: "dry",
    volumeNote: "The orthostatic fall in blood pressure with a compensatory rise in heart rate, flat neck veins and dry mucous membranes support ECF volume depletion. The absence of edema argues against increased ECF volume.",
    events: [iso(-2.5)],
    osmNote: "Sodium and water were lost in similar proportions, so total osmolality and tonicity both remain normal despite the large fluid loss.",
    icfNote: "ECF and ICF tonicity are equal, so there is no osmotic gradient across the membrane and no net water shift. ECF volume is decreased, but ICF and cell volume remain unchanged. This pattern is an isotonic volume contraction.",
    brainNote: "Cell volume is unchanged, so no osmotic effect on the brain is expected, which fits the normal mental status. Severe hypoperfusion could still impair mental status by a different mechanism.",
    urine: { osm: 650, na: 10, extra: 'Urine output low' },
    water: "holding",
    salt: "holding",
    waterNote: "Concentrated urine (650, well above serum 290) with low urine output shows the kidney is conserving water. ADH is released in response to the reduced effective circulating volume.",
    saltNote: "A urine sodium of 10 shows the kidney is sodium avid: it is conserving sodium, as expected when it senses low effective arterial blood volume.",
    kidneyRole: "compensatory",
    roleNote: "Compensatory. Conserving sodium and water is an appropriate response to reduced effective circulation and helps restore ECF volume. The losses are from the gut, not the kidney.",
    chain: ["Profuse watery diarrhea", "Salt and water are lost in isotonic proportion", ["ECF volume falls", "ECF osmolality is unchanged, so no water crosses the cell membrane"], "Lower plasma volume: tachycardia and orthostatic hypotension"],
    debrief: {"who": "Young adult with acute diarrhea after travel.", "what": "Isotonic gastrointestinal fluid loss decreased ECF volume and impaired circulation. Stool is roughly isotonic, so sodium and water left the ECF together. Tonicity remained normal, so there was no net water shift and ICF volume was unchanged.", "findings": "Orthostatic, flat neck veins, dry mucosa; Na⁺ 140, total serum osmolality 290, effective osmolality 285, raised Hct; urine osm 650, urine Na⁺ 10, low urine output.", "affected": "Circulation: continued losses can progress to hypovolemic shock. Brain: unaffected."},
    dangerKey: "circulation",
    needEcf: 'in', needCells: 'none', needNote: 'Fill the ECF; the cells are fine, so give fluid that does not change tonicity.',
    safety: 'Na⁺ is normal, so there is no sodium speed limit here. Reassess volume after each bolus and check K⁺ and HCO₃⁻, which diarrhea also depletes.',
    grades: {
      ns: ['best', 'Isotonic: stays in the ECF and refills it without moving water into or out of cells.'],
      lr: ['best', 'Near-isotonic: refills the ECF; a common first choice for GI losses.'],
      d5w: ['harmful', 'Two-thirds goes into cells and Na⁺ falls. It barely refills the circulation.'],
      hts: ['harmful', 'Pulls water out of normal cells and raises Na⁺ for no reason.'],
      restrict: ['harmful', 'The patient is already dry.'],
      loop: ['harmful', 'Removes more ECF from a dry patient.'],
    },
  },
  {
    id: 'siadh',
    title: "Nausea in a smoker with a lung mass",
    story: "A 66-year-old with a 50-pack-year smoking history has a central lung mass on chest CT; biopsy confirms small cell lung carcinoma. The patient is admitted for staging and has mild nausea but is otherwise well.",
    dx: "Syndrome of inappropriate antidiuretic hormone secretion (SIADH) from small cell lung carcinoma.",
    tests: ["TSH and morning cortisol normal", "No diuretics or other drugs that cause hyponatremia"],
    symptoms: "Mild nausea, no vomiting.",
    danger: {"brain": "Alert, oriented, no confusion.", "circulation": "HR 78, BP 132/80."},
    affectedNote: "Circulation is not impaired: heart rate and blood pressure are normal. Mild nausea can occur with hyponatremia (the hyponatremia guideline lists nausea without vomiting as a moderately severe symptom), but it is nonspecific, and the patient has no confusion or altered level of consciousness. “Brain only” and “Neither” are both accepted here; the cells step shows why the brain is at risk.",
    brainShort: "possibly affected (mild nausea, which is nonspecific)",
    exam: ["No orthostatic change", "Normal neck veins", "Moist mucous membranes", "No edema"],
    volume: "euvolemic",
    volumeNote: "The patient is clinically euvolemic: no orthostatic change, normal neck veins, moist mucous membranes and no edema. In the model, total body water and ECF volume are modestly increased, but not enough to produce edema or other bedside signs of volume excess, because most of the retained water has moved into cells.",
    events: [fluid(3.5, 0)],
    osmNote: "Excess water lowers the sodium concentration, total osmolality and tonicity: water retention is the initiating event, and the low sodium is its result.",
    icfNote: "In the acute shift, before osmotic equilibration, the lower ECF tonicity drives a net shift of water into cells until the two are equal. ICF and cell volume increase. This pattern is a hypotonic volume expansion, with most of the retained water inside cells.",
    brainNote: "Brain cells take up water. Mild nausea is compatible with this but not specific. Over 24–48 hours, brain cells export K⁺ and Cl⁻ and then organic osmolytes (such as glutamine, taurine and myo-inositol), bringing their volume back toward normal; the model does not show this adaptation. This is why chronic hyponatremia (more than 48 h) causes fewer symptoms than an acute fall of the same size. A larger or faster fall in sodium can cause confusion, seizures and cerebral edema.",
    urine: { osm: 600, na: 50 },
    water: "holding",
    salt: "losing",
    waterNote: "Despite hypotonic plasma, the kidney is not excreting maximally dilute urine: a urine osmolality of 600 shows it is conserving water. Low tonicity should suppress ADH, so the persistent ADH activity is inappropriate; in this case it is attributed to ectopic secretion by the small cell carcinoma.",
    saltNote: "A urine sodium of 50 shows the kidney is not sodium avid, consistent with clinical euvolemia: there is no low-volume signal to conserve sodium.",
    kidneyRole: "driver",
    roleNote: "Primary driver. The kidney itself is normal, but it is acting on inappropriate ADH: it conserves water when low tonicity calls for excreting it, and that water retention causes the hyponatremia.",
    chain: ["Tumor cells secrete ADH (paraneoplastic)", "ADH makes the collecting ducts reabsorb free water", "Retained water dilutes the ECF: serum Na⁺ and osmolality fall", "Water moves into cells until osmolality is equal on both sides", "About two-thirds of the retained water is now in cells, so ECF volume looks normal"],
    debrief: {"who": "Older smoker with small cell lung carcinoma.", "what": "SIADH from the tumor (a paraneoplastic syndrome) impaired free water excretion, causing hypotonic hyponatremia and a net osmotic shift of water into cells. Most of the retained water is inside cells, so the patient remains clinically euvolemic despite modest total body water expansion.", "findings": "Clinically euvolemic; Na⁺ 129, total serum osmolality 267, effective osmolality 263; urine osm 600, urine Na⁺ 50; normal TSH and cortisol.", "affected": "Brain: at risk; mild nausea may be related but is not specific. A further or faster fall causes cerebral edema. Circulation: unaffected."},
    dangerKey: "brain", dangerAlso: ["neither"],
    needEcf: 'none', needCells: 'out', needNote: 'Volume is fine. The cells hold excess water.',
    adhUosm: 600,
    safety: 'Chronic hyponatremia: raise Na⁺ no more than 8–10 mmol/L in 24 h, and no more than 8 if osmotic demyelination risk is high (Na⁺ ≤105, low K⁺, alcohol use, malnutrition, liver disease). Too fast a rise can cause osmotic demyelination days later. Check Na⁺ every 4–6 h; D5W or desmopressin can bring an overshoot back down.',
    grades: {
      restrict: ['best', 'Removes the free water that ADH is holding. Slow and safe for mild symptoms.'],
      hts: ['ok', 'Reserved for severe symptoms. Mild nausea does not need it, and in chronic hyponatremia a fast rise risks osmotic demyelination.'],
      ns: ['harmful', 'The saline trap: urine (600) is more concentrated than saline (308). The kidney excretes the salt and keeps the water, so Na⁺ falls.'],
      lr: ['harmful', 'Same trap, slightly worse.'],
      d5w: ['harmful', 'More free water for a kidney that cannot excrete it.'],
      loop: ['ok', 'Sometimes combined with salt tablets to lower urine osmolality. Not first-line alone.'],
    },
  },
  {
    id: 'hf',
    title: "Breathless with swollen legs",
    story: "A 72-year-old with heart failure (ejection fraction 25% on an echocardiogram 3 months ago) ran out of prescribed furosemide 3 weeks ago. Breathlessness and leg swelling have worsened over two weeks, and the patient is now short of breath lying flat.",
    dx: "Acute decompensated heart failure with reduced ejection fraction (HFrEF).",
    tests: ["Chest X-ray: pulmonary vascular congestion, small bilateral pleural effusions", "BNP 1,450 pg/mL (raised)"],
    testsVolume: true,
    danger: {"brain": "Alert, mildly fatigued.", "circulation": "BP 104/70, HR 102, RR 24, SpO₂ 90% on room air; cool hands."},
    affectedNote: "Circulation is affected: tachycardia, a low-normal BP, cool hands and an SpO₂ of 90% indicate poor cardiac output and tissue perfusion, despite the excess ECF volume you will assess next. The patient is alert and has no observable neurologic dysfunction.",
    brainShort: "not affected (alert; Na⁺ 131 is mild)",
    exam: ["Raised JVP", "Crackles at both lung bases", "Pitting edema to the knees", "Weight up 5 kg in 2 weeks"],
    volume: "wet",
    volumeNote: "A raised JVP, pitting edema, bibasal crackles, pleural effusions and a 5 kg weight gain establish an increased ECF volume. Effective arterial blood volume is still reduced: with an ejection fraction of 25%, the ventricle cannot provide adequate forward flow. Pressure backs up into the pulmonary veins (pulmonary venous congestion), and fluid filters out of the capillaries into the lung interstitium and alveoli (pulmonary edema, heard as crackles) and into the legs (peripheral edema). This pattern is ECF volume excess with a low effective circulating volume.",
    events: [fluid(5, 110)],
    osmNote: "More water than sodium was retained, so the sodium concentration, total osmolality and tonicity are all low.",
    icfNote: "In the acute shift, before osmotic equilibration, the lower ECF tonicity drives a net shift of water into cells. ICF and cell volume increase slightly. This pattern is a hypotonic volume expansion.",
    brainNote: "There are no neurologic findings: the hyponatremia is mild (Na⁺ 131) and developed over about two weeks. Over 24–48 hours, brain cells export osmolytes and limit swelling; the model does not show this adaptation.",
    urine: { osm: 450, na: 8 },
    water: "holding",
    salt: "holding",
    waterNote: "A urine osmolality of 450 despite low serum tonicity shows the kidney is conserving water. Low effective arterial blood volume stimulates ADH release even when tonicity is low (nonosmotic ADH release).",
    saltNote: "A urine sodium of 8 shows the kidney is sodium avid. A loop diuretic would raise it, but this patient has not taken one for 3 weeks.",
    kidneyRole: "maladaptive",
    roleNote: "Maladaptive compensation. The kidney responds appropriately to the signal it senses, low renal perfusion from low cardiac output, by conserving sodium and water. For the whole patient this is maladaptive: ECF volume is already increased, so the retained fluid raises venous pressures and worsens the peripheral edema and pulmonary edema.",
    chain: ["The weak ventricle lowers cardiac output", "The kidney senses low perfusion: it retains salt, and ADH increases water retention", ["ECF volume expands", "More water than salt is retained: Na⁺ and osmolality fall"], "High venous pressure moves fluid into the interstitium: peripheral edema and pulmonary edema"],
    debrief: {"who": "Older adult with heart failure, ejection fraction 25%.", "what": "Heart failure produced ECF volume excess while effective circulation remained low. The weak heart lowers renal perfusion; the kidney conserves sodium and, through ADH, extra water. ECF volume expands (peripheral and pulmonary edema). Water retention exceeded sodium retention, lowering tonicity and producing an initial net water shift into cells without overt neurologic dysfunction.", "findings": "Raised JVP, crackles, edema, weight up 5 kg; pulmonary vascular congestion and effusions on chest X-ray; BNP raised; Na⁺ 131, total serum osmolality 271, effective osmolality 266; urine osm 450, urine Na⁺ 8.", "affected": "Circulation: poor forward flow, with pulmonary venous congestion and pulmonary edema. Brain: no observable dysfunction."},
    dangerKey: "circulation",
    needEcf: 'out', needCells: 'out', needNote: 'Remove ECF (salt and water), and more water than salt to bring tonicity up.',
    safety: 'Check K⁺, Mg²⁺ and creatinine during diuresis. Fluid restriction helps the Na⁺. Keep the Na⁺ rise within 8–10 mmol/L in 24 h; diuresis rarely overshoots, but vaptans can.',
    grades: {
      loop: ['best', 'Removes salt and water; the urine is hypotonic, so Na⁺ also improves. Add fluid restriction.'],
      restrict: ['ok', 'Helps Na⁺, but does not remove the excess salt driving the edema.'],
      ns: ['harmful', 'Adds salt and water to an overloaded patient. The kidney keeps it all.'],
      lr: ['harmful', 'More volume for an overloaded patient.'],
      d5w: ['harmful', 'Free water lowers Na⁺ further.'],
      hts: ['harmful', 'Adds salt load; only considered with diuretics in specialist care.'],
    },
  },
  {
    id: 'hhs',
    title: "Drowsy after a week of thirst",
    story: "A 70-year-old with type 2 diabetes has had a week of increasing thirst and large urine volumes, and is now drowsy.",
    dx: "Hyperosmolar hyperglycemic state (HHS).",
    tests: ["β-hydroxybutyrate 0.6 mmol/L (< 3.0: no significant ketonemia)", "Arterial pH 7.36, bicarbonate 22 mmol/L (no acidosis)"],
    danger: {"brain": "Drowsy, slow to answer.", "circulation": "HR 116, BP 94/58."},
    affectedNote: "Both are affected. Hypotension and tachycardia (HR 116, BP 94/58) indicate impaired circulation. Drowsiness with slow responses indicates neurologic dysfunction, which may reflect hypertonicity, severe volume depletion, or both.",
    brainShort: "affected (drowsy)",
    exam: ["Orthostatic: BP falls 20/10 mm Hg", "Flat neck veins", "Very dry mucous membranes", "Weight down 8 kg in a week"],
    volume: "dry",
    volumeNote: "The orthostatic fall in blood pressure, flat neck veins, very dry mucous membranes and hypotension support marked ECF volume depletion. The 8 kg weight loss reflects a large total body water deficit; the examination does not establish an exact ECF volume.",
    events: [{ water: -8, salt: -1475, glu: 475, urea: 300 }],
    osmNote: "Sodium is low, yet total osmolality is high: glucose adds about 59 mOsm/kg. Glucose is acting as an effective osmole, so tonicity is high too. Urea (BUN 42) adds to total osmolality but not to tonicity. Both values meet the 2024 consensus criteria for HHS (effective osmolality above 300 or total above 320 mOsm/kg).",
    icfNote: "In the acute shift, before osmotic equilibration, glucose raises ECF tonicity above ICF tonicity, so there is a net shift of water out of cells. ICF and cell volume decrease. Water leaving the cells dilutes the sodium (translocational hyponatremia). This pattern is a hypertonic volume contraction.",
    brainNote: "Brain cells lose water. Cellular dehydration and impaired perfusion may both contribute to the drowsiness. Over 24–48 hours, brain cells gain electrolytes and then organic osmolytes, limiting shrinkage; the model does not show this adaptation.",
    urine: { osm: 550, na: 50, extra: 'Urine glucose 4+, large urine volume' },
    water: "losing",
    salt: "losing",
    waterNote: "The kidney is losing water despite marked volume depletion. Glucosuria produces an osmotic diuresis: glucose left in the tubule holds water with it. The urine osmolality of 550 is high because of glucose and may coexist with strong ADH activity; severe hypovolemia and hypertonicity should both stimulate ADH, but the large urine volume shows water and sodium losses continue despite that signal.",
    saltNote: "A urine sodium of 50 despite a decreased ECF volume shows sodium is being lost, carried out with the glucose and water. A spot urine sodium concentration does not by itself measure total sodium loss.",
    kidneyRole: "driver",
    roleNote: "Primary driver. Filtered glucose exceeds what the tubule can reabsorb, and the osmotic diuresis drives ongoing water and sodium loss, worsening the volume depletion despite appropriate conservation signals.",
    chain: ["Insulin deficiency: glucose accumulates in the ECF", "ECF osmolality rises", ["Water moves out of cells: cells shrink and Na⁺ is diluted", "Filtered glucose exceeds reabsorption and carries water and salt into the urine"], "Decreased ECF volume and shrunken brain cells: orthostatic and drowsy"],
    debrief: {"who": "Older adult with type 2 diabetes.", "what": "HHS caused a hypertonic volume contraction. Severe hyperglycemia raised tonicity and drew water out of cells, diluting Na⁺. Glucosuria then drove ongoing water and sodium loss, decreasing ECF volume and impairing circulation.", "findings": "Glucose 1059 mg/dL; Na⁺ 132 but total serum osmolality 338 and effective osmolality 323; BUN 42; β-hydroxybutyrate 0.6 mmol/L, pH 7.36, bicarbonate 22 mmol/L; dry, orthostatic, weight down 8 kg; urine glucose 4+.", "affected": "Both: brain (cellular dehydration and impaired perfusion) and circulation (decreased ECF volume)."},
    dangerKey: "both",
    needEcf: 'in', needCells: 'in', needNote: 'Fill the ECF first. The cells need water too, but fixing glucose with insulin will move water back into them.',
    safety: 'Use 0.9% saline first. Na⁺ will rise as glucose falls; that is expected. Track osmolality and aim for a fall of 3–8 mOsm/kg per hour, with glucose falling 4–6 mmol/L (72–108 mg/dL) per hour. Once corrected for glucose, Na⁺ should fall no more than 10 mmol/L in 24 h. Guidelines differ on when to start insulin; low-dose insulin usually follows fluids. Replace K⁺.',
    grades: {
      ns: ['best', 'Volume first. As glucose falls, water returns to cells and Na⁺ rises. Insulin follows once fluids are under way.'],
      lr: ['ok', 'Also refills volume.'],
      d5w: ['harmful', 'Adds glucose to a patient whose problem is glucose.'],
      hts: ['harmful', 'Tonicity is already high.'],
      restrict: ['harmful', 'The patient is dry.'],
      loop: ['harmful', 'Removes more volume.'],
    },
  },
];
