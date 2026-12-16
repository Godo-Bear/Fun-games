// IP Australia & MedTech mode puzzles.
// Theme: Australian patent law (Patents Act 1990 (Cth), IP Australia), the TGA / ARTG,
// and Australian medical-device innovation.
// To add a puzzle, append to the relevant array. Strands boards are generated with `npm run gen:strands`.
import type { PuzzleSet } from './types.ts';
import { medtechInventors } from './inventors.ts';
import { medtechClues, medtechClueDecoys } from './clues.ts';

export const medtechPuzzles: PuzzleSet = {
  wordle: [
    { id: 'mw01', answer: 'STENT', blurb: 'Drug-eluting coronary stents are Class III devices on the ARTG.' },
    { id: 'mw02', answer: 'CLAIM', blurb: 'Under s 40(2)(b) of the Patents Act 1990, a complete specification must end with claims defining the invention.' },
    { id: 'mw03', answer: 'PRIOR', blurb: "Australia's prior art base includes information made publicly available anywhere in the world." },
    { id: 'mw04', answer: 'GRAFT', blurb: "Perth surgeon Fiona Wood co-developed spray-on skin as an alternative to traditional skin grafts." },
    { id: 'mw05', answer: 'VALVE', blurb: 'Implantable heart valves sit in the TGA’s highest-risk device class: Class III.' },
    { id: 'mw06', answer: 'PROBE', blurb: 'Australia’s Ultrasonics Institute pioneered grey-scale ultrasound imaging in the early 1970s.' },
    { id: 'mw07', answer: 'LASER', blurb: 'Medical devices such as surgical lasers must be included on the ARTG before supply in Australia.' },
    { id: 'mw08', answer: 'DRAFT', blurb: 'Patent attorneys in Australia are registered by the Trans-Tasman IP Attorneys Board.' },
    { id: 'mw09', answer: 'NOVEL', blurb: 'Novelty is judged against the prior art base under s 18(1)(b)(i) of the Patents Act 1990.' },
    { id: 'mw10', answer: 'SCOPE', blurb: 'The broader a claim’s scope, the more prior art it may run into.' },
    { id: 'mw11', answer: 'TRIAL', blurb: 'Under the CTN scheme, sponsors notify the TGA of clinical trials of unapproved goods.' },
    { id: 'mw12', answer: 'CLASS', blurb: 'The TGA classifies medical devices as Class I, IIa, IIb, III or AIMD, by risk.' },
    { id: 'mw13', answer: 'GRANT', blurb: 'A standard patent lasts up to 20 years — up to 25 for certain pharmaceutical substances with an extension.' },
    { id: 'mw14', answer: 'LAPSE', blurb: 'If continuation fees are not paid, an Australian standard patent application lapses.' },
    { id: 'mw15', answer: 'SERUM', blurb: 'CSL began in 1916 as the Commonwealth Serum Laboratories.' },
    { id: 'mw16', answer: 'PULSE', blurb: 'Pulse oximeters estimate blood oxygen saturation using red and infrared light.' },
    { id: 'mw17', answer: 'GAUZE', blurb: 'Many wound dressings are regulated in Australia as medical devices.' },
    { id: 'mw18', answer: 'ASSAY', blurb: 'In vitro diagnostic assays are regulated by the TGA as IVD medical devices.' },
    { id: 'mw19', answer: 'CLAMP', blurb: 'Surgical clamps are among the oldest instruments in the operating theatre.' },
    { id: 'mw20', answer: 'TRADE', blurb: 'IP Australia registers trade marks as well as patents, designs and plant breeder’s rights.' },
  ],

  connections: [
    {
      id: 'mc01',
      groups: [
        { level: 0, category: 'Parts of a patent specification', words: ['ABSTRACT', 'CLAIMS', 'DRAWINGS', 'DESCRIPTION'] },
        { level: 1, category: 'Cardiac devices', words: ['PACEMAKER', 'STENT', 'DEFIBRILLATOR', 'VALVE'] },
        { level: 2, category: 'Kinds of Australian patent application', words: ['STANDARD', 'PROVISIONAL', 'INNOVATION', 'DIVISIONAL'] },
        { level: 3, category: '___ ART', words: ['PRIOR', 'STATE OF THE', 'POP', 'CLIP'] },
      ],
    },
    {
      id: 'mc02',
      groups: [
        { level: 0, category: 'Medical device regulators', words: ['TGA', 'FDA', 'MHRA', 'MEDSAFE'] },
        { level: 1, category: 'Australian inventions', words: ['BIONIC EAR', 'CPAP', 'SPRAY-ON SKIN', 'WI-FI'] },
        { level: 2, category: 'Stages of an Australian patent application', words: ['EXAMINATION', 'ACCEPTANCE', 'OPPOSITION', 'GRANT'] },
        { level: 3, category: '___ OFFICE', words: ['BOX', 'POST', 'HEAD', 'PATENT'] },
      ],
    },
    {
      id: 'mc03',
      groups: [
        { level: 0, category: 'Surgical instruments', words: ['SCALPEL', 'FORCEPS', 'RETRACTOR', 'TROCAR'] },
        { level: 1, category: 'Imaging modalities', words: ['MRI', 'CT', 'ULTRASOUND', 'X-RAY'] },
        { level: 2, category: 'Requirements for a valid Australian patent', words: ['NOVELTY', 'INVENTIVE STEP', 'UTILITY', 'MANNER OF MANUFACTURE'] },
        { level: 3, category: '___SCOPE', words: ['MICRO', 'ENDO', 'STETHO', 'HORO'] },
      ],
    },
    {
      id: 'mc04',
      groups: [
        { level: 0, category: 'Parts of a syringe', words: ['BARREL', 'PLUNGER', 'NEEDLE', 'FLANGE'] },
        { level: 1, category: 'IP rights registered by IP Australia', words: ['PATENT', 'TRADE MARK', 'DESIGN', "PLANT BREEDER'S RIGHT"] },
        { level: 2, category: 'ASX-listed Australian medtech companies', words: ['COCHLEAR', 'RESMED', 'NANOSONICS', 'POLYNOVO'] },
        { level: 3, category: '___ PATCH', words: ['NICOTINE', 'EYE', 'CABBAGE', 'PUMPKIN'] },
      ],
    },
    {
      id: 'mc05',
      groups: [
        { level: 0, category: 'Bones of the leg', words: ['FEMUR', 'TIBIA', 'FIBULA', 'PATELLA'] },
        { level: 1, category: 'People in patent prosecution', words: ['EXAMINER', 'ATTORNEY', 'INVENTOR', 'APPLICANT'] },
        { level: 2, category: 'Implant materials', words: ['TITANIUM', 'NITINOL', 'SILICONE', 'COBALT'] },
        { level: 3, category: 'Famous fictional doctors', words: ['WHO', 'STRANGE', 'DOLITTLE', 'HOUSE'] },
      ],
    },
    {
      id: 'mc06',
      groups: [
        { level: 0, category: 'Vital signs', words: ['PULSE', 'TEMPERATURE', 'BLOOD PRESSURE', 'RESPIRATION'] },
        { level: 1, category: 'Transitional phrases in claims', words: ['COMPRISING', 'CONSISTING OF', 'INCLUDING', 'CHARACTERISED BY'] },
        { level: 2, category: 'Operating theatre roles', words: ['SURGEON', 'ANAESTHETIST', 'SCRUB NURSE', 'ORDERLY'] },
        { level: 3, category: 'Hidden numbers', words: ['CANINE', 'OFTEN', 'STONE', 'WEIGHT'] },
      ],
    },
    {
      id: 'mc07',
      groups: [
        { level: 0, category: 'Parts of a stethoscope', words: ['BELL', 'DIAPHRAGM', 'TUBING', 'EARPIECES'] },
        { level: 1, category: 'Remedies for patent infringement', words: ['INJUNCTION', 'DAMAGES', 'ACCOUNT OF PROFITS', 'DELIVERY UP'] },
        { level: 2, category: 'CSIRO-linked inventions', words: ['WI-FI', 'POLYMER BANKNOTES', 'RELENZA', 'AEROGARD'] },
        { level: 3, category: 'Anagrams of body parts', words: ['EARTH', 'BELOW', 'KEEN', 'SHIP'] },
      ],
    },
    {
      id: 'mc08',
      groups: [
        { level: 0, category: 'Blood components', words: ['PLASMA', 'PLATELETS', 'RED CELLS', 'WHITE CELLS'] },
        { level: 1, category: 'Types of patent claim', words: ['PRODUCT', 'METHOD', 'APPARATUS', 'SYSTEM'] },
        { level: 2, category: 'Diabetes tech', words: ['INSULIN PUMP', 'CGM', 'LANCET', 'GLUCOMETER'] },
        { level: 3, category: 'BLOODY ___ (Aussie or otherwise)', words: ['OATH', 'MARY', 'NOSE', 'VALENTINE'] },
      ],
    },
    {
      id: 'mc09',
      groups: [
        { level: 0, category: 'Orthopaedic hardware', words: ['PLATE', 'SCREW', 'ROD', 'PIN'] },
        { level: 1, category: 'Fees paid to IP Australia', words: ['APPLICATION', 'EXAMINATION', 'ACCEPTANCE', 'RENEWAL'] },
        { level: 2, category: 'Sterilisation methods', words: ['AUTOCLAVE', 'GAMMA RAYS', 'ETHYLENE OXIDE', 'E-BEAM'] },
        { level: 3, category: 'Palindromes', words: ['REFER', 'LEVEL', 'ROTOR', 'RADAR'] },
      ],
    },
    {
      id: 'mc10',
      groups: [
        { level: 0, category: 'Hospital departments', words: ['EMERGENCY', 'RADIOLOGY', 'ONCOLOGY', 'CARDIOLOGY'] },
        { level: 1, category: 'PATENT ___', words: ['POOL', 'TROLL', 'THICKET', 'ATTORNEY'] },
        { level: 2, category: 'Wearable health tech', words: ['SMARTWATCH', 'HOLTER MONITOR', 'HEARING AID', 'FITNESS BAND'] },
        { level: 3, category: 'HEART___', words: ['BURN', 'BREAK', 'THROB', 'LAND'] },
      ],
    },
  ],

  strands: [
    { id: 'ms01', clue: 'Scrub in', spangram: 'SURGICALTOOLS', words: ['SCALPEL', 'FORCEPS', 'SUTURE', 'RETRACTOR', 'TROCAR'] },
    { id: 'ms02', clue: 'Home-grown ingenuity', spangram: 'MADEINAUSTRALIA', words: ['BIONICEAR', 'CPAP', 'PACEMAKER', 'SPRAYONSKIN'] },
    { id: 'ms03', clue: 'Paper trail', spangram: 'PATENTDOCUMENT', words: ['ABSTRACT', 'CLAIMS', 'DRAWINGS', 'SUMMARY', 'TITLE'] },
    { id: 'ms04', clue: 'Picture this', spangram: 'IMAGING', words: ['XRAY', 'ULTRASOUND', 'MAMMOGRAM', 'ANGIOGRAM', 'ENDOSCOPY'] },
    { id: 'ms05', clue: 'The road to grant', spangram: 'PROSECUTION', words: ['FILING', 'EXAMINATION', 'ACCEPTANCE', 'OPPOSITION'] },
    { id: 'ms06', clue: 'Keep the beat', spangram: 'HEARTHELPERS', words: ['PACEMAKER', 'STENT', 'VALVE', 'DEFIBRILLATOR', 'LVAD'] },
    { id: 'ms07', clue: 'Registered in Canberra', spangram: 'IPAUSTRALIA', words: ['PATENTS', 'TRADEMARKS', 'DESIGNS', 'PLANTBREEDERS'] },
    { id: 'ms08', clue: 'Therapeutic goods', spangram: 'TGACOMPLIANCE', words: ['ARTG', 'SPONSOR', 'RECALL', 'AUDIT', 'LABELS', 'CLASSES'] },
    { id: 'ms09', clue: 'Made to stay inside', spangram: 'BIOMATERIAL', words: ['TITANIUM', 'NITINOL', 'COBALT', 'SILICONE', 'COLLAGEN'] },
    { id: 'ms10', clue: 'Mind your language', spangram: 'CLAIMWORDS', words: ['COMPRISING', 'WHEREIN', 'PREAMBLE', 'DEPENDENT', 'SAID'] },
    { id: 'ms11', clue: 'Bare bones', spangram: 'SKELETON', words: ['FEMUR', 'TIBIA', 'FIBULA', 'SKULL', 'PATELLA', 'PELVIS', 'RADIUS'] },
  ],

  mini: [
    {
      id: 'mm01',
      title: 'Claim Check',
      grid: ['CLAIM', 'L#M#E', 'AVOID', 'S#N#I', 'SIGMA'],
      clues: {
        CLAIM: 'Part of a patent that defines the monopoly',
        AVOID: 'Design around, as a rival’s patent',
        SIGMA: 'Six ___ (quality-control methodology)',
        CLASS: 'TGA risk category, e.g. IIa or III',
        AMONG: 'In the midst of',
        MEDIA: 'Culture ___ (what grows in a petri dish)',
      },
    },
    {
      id: 'mm02',
      title: 'Search Report',
      grid: ['PROBE', 'A#M#A', 'PRIOR', 'E#T#N', 'RISKS'],
      clues: {
        PROBE: 'Ultrasound transducer, informally',
        PRIOR: '___ art (what an examiner searches)',
        RISKS: 'Hazards assessed under ISO 14971',
        PAPER: 'Journal article that can become prior art',
        OMITS: 'Leaves out, as a claim element',
        EARNS: 'Brings in, as royalties',
      },
    },
    {
      id: 'mm03',
      title: 'TAVI Time',
      grid: ['VALVE', 'O#E#N', 'TOAST', 'E#D#R', 'RISKY'],
      clues: {
        VALVE: 'Heart part a TAVI procedure replaces',
        TOAST: 'Raise a glass to',
        RISKY: 'Like a Class III device, relatively speaking',
        VOTER: 'Aussie at the ballot box (it’s compulsory!)',
        LEADS: 'Pacemaker wires',
        ENTRY: 'Listing on the ARTG, e.g.',
      },
    },
    {
      id: 'mm04',
      title: 'Light Work',
      grid: ['LASER', 'A#H#E', 'PROOF', 'S#R#E', 'ENTER'],
      clues: {
        LASER: 'Light-based tool used in LASIK',
        PROOF: 'Evidence',
        ENTER: 'Key pressed to submit an online filing',
        LAPSE: 'What an application does if continuation fees go unpaid',
        SHORT: 'Brief',
        REFER: 'Cite, as an examiner does with a document',
      },
    },
    {
      id: 'mm05',
      title: 'Commonwealth Labs',
      grid: ['SERUM', 'C#A#I', 'ALIEN', 'N#S#E', 'STEPS'],
      clues: {
        SERUM: 'The “S” in CSL’s original name',
        ALIEN: 'Extraterrestrial',
        STEPS: 'Staircase parts',
        SCANS: 'MRIs and CTs',
        RAISE: 'Bring up, as an objection',
        MINES: 'Kalgoorlie’s gold ___',
      },
    },
    {
      id: 'mm06',
      title: 'Attorney’s Desk',
      grid: ['DRAFT', 'E#B#I', 'EXIST', 'D#D#L', 'SCENE'],
      clues: {
        DRAFT: 'Prepare a specification, as a patent attorney',
        EXIST: 'Be',
        SCENE: 'Crime ___ investigation',
        DEEDS: 'Property documents',
        ABIDE: 'Tolerate',
        TITLE: 'Short name at the top of a patent specification',
      },
    },
    {
      id: 'mm07',
      title: 'Something New',
      grid: ['NOVEL', 'O#O#E', 'TYING', 'E#C#A', 'STEEL'],
      clues: {
        NOVEL: 'New, in patent-speak',
        TYING: 'Knotting, as a suture',
        STEEL: 'Surgical ___ (316L, e.g.)',
        NOTES: 'Lab book entries',
        VOICE: 'Focus of a speech pathologist',
        LEGAL: 'Kind of opinion from a patent attorney',
      },
    },
    {
      id: 'mm08',
      title: 'Ward Round',
      grid: ['ADMIT', 'N#O#R', 'GAUZE', 'R#S#N', 'YIELD'],
      clues: {
        ADMIT: 'Check into hospital',
        GAUZE: 'Wound-dressing fabric',
        YIELD: 'Manufacturing output, as a percentage',
        ANGRY: 'Inflamed, as a wound might look',
        MOUSE: 'Common lab animal',
        TREND: 'Direction of the market',
      },
    },
    {
      id: 'mm09',
      title: 'Cath Lab',
      grid: ['STENT', 'C#I#U', 'OUGHT', 'P#H#O', 'EATER'],
      clues: {
        STENT: 'Mesh tube that props open an artery',
        OUGHT: 'Should',
        EATER: 'Diner',
        SCOPE: 'Breadth of a claim',
        EIGHT: 'Maximum term, in years, of an Australian innovation patent',
        TUTOR: 'Private teacher',
      },
    },
    {
      id: 'mm10',
      title: 'Donor Card',
      grid: ['ORGAN', 'F#R#E', 'TRADE', 'E#F#D', 'NOTES'],
      clues: {
        ORGAN: 'Donated kidney, e.g.',
        TRADE: '___ mark (IP right registered by IP Australia)',
        NOTES: 'Lecture jottings',
        OFTEN: 'Frequently',
        GRAFT: 'Skin ___ (burns treatment)',
        NEEDS: 'Requirements',
      },
    },
    {
      id: 'mm11',
      title: 'Sealed',
      grid: ['GRANT', 'O#R#E', 'OBEYS', 'D#N#T', 'YEARS'],
      clues: {
        GRANT: 'What follows acceptance if no one opposes',
        OBEYS: 'Complies with',
        YEARS: 'A standard patent lasts twenty of these',
        GOODY: '___ bag (conference freebie)',
        ARENA: 'Rod Laver ___',
        TESTS: 'Lab assays',
      },
    },
    {
      id: 'mm12',
      title: 'Phase III',
      grid: ['TRIAL', 'R#D#O', 'USERS', 'T#A#E', 'HOLES'],
      clues: {
        TRIAL: 'Clinical ___ (it may need a CTN)',
        USERS: 'Device operators, in usability engineering',
        HOLES: 'Burr ___ (neurosurgical openings)',
        TRUTH: 'Opposite of a lie',
        IDEAL: 'Perfect',
        LOSES: 'Is defeated in the Federal Court, say',
      },
    },
  ],
  inventors: medtechInventors,
  clues: medtechClues,
  clueDecoys: medtechClueDecoys,
};
