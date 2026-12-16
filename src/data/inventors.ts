// Brainchild: match each medical breakthrough to the people behind it.
// Each puzzle has 5 pairs; inventors must be unique within a puzzle. Unlimited mode also builds Spec Sleuth clue sets from these.
import type { InventorsPuzzle } from './types.ts';

export const medtechInventors: InventorsPuzzle[] = [
  {
    id: 'mi01',
    title: 'Heart of the Matter',
    pairs: [
      { invention: 'Fully implantable pacemaker', detail: 'The first pacemaker implanted entirely inside a patient, 1958.', inventor: 'Rune Elmqvist & Åke Senning', place: 'Stockholm, Sweden', fact: 'An engineer and a surgeon implanted it at the Karolinska Institute.' },
      { invention: 'Coronary balloon angioplasty', detail: 'A balloon catheter widens a narrowed artery without open surgery, 1977.', inventor: 'Andreas Grüntzig', place: 'Zurich, Switzerland', fact: 'The first patient was awake throughout the procedure.' },
      { invention: 'Portable defibrillator', detail: 'A defibrillator small enough to travel in an ambulance, 1965.', inventor: 'Frank Pantridge', place: 'Belfast, Northern Ireland', fact: 'The first version ran off car batteries and weighed about 70 kg.' },
      { invention: 'First human heart transplant', detail: 'A landmark operation in December 1967.', inventor: 'Christiaan Barnard', place: 'Cape Town, South Africa', fact: 'It took place at Groote Schuur Hospital.' },
      { invention: 'Multi-channel cochlear implant (“bionic ear”)', detail: 'First implanted in a patient in 1978.', inventor: 'Graeme Clark', place: 'Melbourne, Australia', fact: 'His University of Melbourne work became the basis of Cochlear Ltd.' },
    ],
  },
  {
    id: 'mi02',
    title: 'Seeing Inside',
    pairs: [
      { invention: 'X-rays', detail: 'A new kind of ray that photographed the bones of a hand, 1895.', inventor: 'Wilhelm Röntgen', place: 'Würzburg, Germany', fact: 'He won the first Nobel Prize in Physics, in 1901.' },
      { invention: 'CT scanner', detail: 'Computed tomography scanned its first patient in 1971.', inventor: 'Godfrey Hounsfield', place: 'London, United Kingdom', fact: 'He built it at EMI — the record company behind the Beatles.' },
      { invention: 'Pulse oximetry', detail: 'Measuring blood oxygen through the fingertip with two wavelengths of light, 1970s.', inventor: 'Takuo Aoyagi', place: 'Tokyo, Japan', fact: 'He developed the principle at Nihon Kohden.' },
      { invention: 'Fibre-optic gastroscope', detail: 'A flexible scope using glass fibres to see inside the stomach, 1957.', inventor: 'Basil Hirschowitz', place: 'Michigan, United States', fact: 'He tested it on himself before trying it on a patient.' },
      { invention: 'String-galvanometer electrocardiograph', detail: 'The first practical ECG, early 1900s.', inventor: 'Willem Einthoven', place: 'Leiden, Netherlands', fact: 'He won the 1924 Nobel Prize in Medicine; his machine weighed around 270 kg.' },
    ],
  },
  {
    id: 'mi03',
    title: 'Pharmacy Shelf',
    pairs: [
      { invention: 'Aspirin', detail: 'A stable form of acetylsalicylic acid, synthesised in 1897.', inventor: 'Felix Hoffmann', place: 'Germany', fact: 'He was a chemist at Bayer, which launched Aspirin in 1899.' },
      { invention: 'Insulin therapy', detail: 'Insulin first isolated and used to treat diabetes, 1921–22.', inventor: 'Frederick Banting & Charles Best', place: 'Toronto, Canada', fact: 'They sold the patent to the University of Toronto for $1 each.' },
      { invention: 'Penicillin', detail: 'A mould that killed bacteria on a forgotten culture plate, 1928.', inventor: 'Alexander Fleming', place: 'London, United Kingdom', fact: 'Australian Howard Florey’s Oxford team later turned it into a usable drug.' },
      { invention: 'Relenza (zanamivir)', detail: 'A flu drug designed by computer modelling of a virus protein, approved 1999.', inventor: 'Mark von Itzstein', place: 'Melbourne, Australia', fact: 'His team at Monash University’s Victorian College of Pharmacy worked with Biota and CSIRO.' },
      { invention: 'Streptomycin', detail: 'The first antibiotic effective against tuberculosis, 1943.', inventor: 'Albert Schatz & Selman Waksman', place: 'New Jersey, United States', fact: 'It was isolated at Rutgers University.' },
    ],
  },
  {
    id: 'mi04',
    title: 'Needle Point',
    pairs: [
      { invention: 'Smallpox vaccine', detail: 'Cowpox material used to protect against smallpox, 1796.', inventor: 'Edward Jenner', place: 'Gloucestershire, United Kingdom', fact: 'The word “vaccine” comes from the Latin vacca, meaning cow.' },
      { invention: 'Rabies vaccine', detail: 'First given to a boy bitten by a rabid dog in 1885.', inventor: 'Louis Pasteur', place: 'Paris, France', fact: 'The boy, Joseph Meister, survived.' },
      { invention: 'HPV vaccine technology', detail: 'Virus-like particles behind the cervical cancer vaccine, 1991.', inventor: 'Ian Frazer & Jian Zhou', place: 'Brisbane, Australia', fact: 'They developed it at the University of Queensland.' },
      { invention: 'Disposable plastic syringe', detail: 'A single-use syringe designed to stop cross-infection, 1956.', inventor: 'Colin Murdoch', place: 'Timaru, New Zealand', fact: 'The pharmacist also invented a tranquilliser dart gun.' },
      { invention: 'Injectable polio vaccine', detail: 'Declared safe and effective in 1955.', inventor: 'Jonas Salk', place: 'Pittsburgh, United States', fact: 'Asked who owned the patent, he famously replied, “Could you patent the sun?”' },
    ],
  },
  {
    id: 'mi05',
    title: 'Theatre Firsts',
    pairs: [
      { invention: 'Public demonstration of ether anaesthesia', detail: 'Surgery without pain, shown to an audience in 1846.', inventor: 'William Morton', place: 'Boston, United States', fact: 'The theatre at Massachusetts General Hospital is now called the “Ether Dome”.' },
      { invention: 'Antiseptic surgery', detail: 'Carbolic acid used to prevent wound infection, 1867.', inventor: 'Joseph Lister', place: 'Glasgow, United Kingdom', fact: 'Listerine mouthwash was named in his honour.' },
      { invention: 'Low-friction hip replacement', detail: 'A metal-on-polyethylene total hip, 1962.', inventor: 'John Charnley', place: 'Wrightington, United Kingdom', fact: 'His design became the template for modern hip replacements.' },
      { invention: 'Gamma Knife', detail: 'Radiosurgery focusing many beams of radiation on a brain target, 1967.', inventor: 'Lars Leksell', place: 'Stockholm, Sweden', fact: 'Despite the name, there is no blade.' },
      { invention: 'Cardiac catheterisation', detail: 'A doctor threaded a catheter into his own heart, 1929.', inventor: 'Werner Forssmann', place: 'Eberswalde, Germany', fact: 'He shared the 1956 Nobel Prize in Medicine for it.' },
    ],
  },
  {
    id: 'mi06',
    title: 'Lab & Clinic',
    pairs: [
      { invention: 'Stethoscope', detail: 'A rolled-paper tube that became a wooden listening device, 1816.', inventor: 'René Laennec', place: 'Paris, France', fact: 'He was too embarrassed to press his ear to a patient’s chest.' },
      { invention: 'Cuff sphygmomanometer', detail: 'An inflatable arm cuff to measure blood pressure, 1896.', inventor: 'Scipione Riva-Rocci', place: 'Turin, Italy', fact: 'Blood pressure readings are still sometimes noted as “RR” after him.' },
      { invention: 'ABO blood groups', detail: 'The discovery that made safe transfusion possible, 1901.', inventor: 'Karl Landsteiner', place: 'Vienna, Austria', fact: 'He won the 1930 Nobel Prize in Medicine.' },
      { invention: 'Artificial kidney (dialysis machine)', detail: 'Built from sausage casing, juice cans and a washing machine, 1943.', inventor: 'Willem Kolff', place: 'Kampen, Netherlands', fact: 'He later worked on artificial hearts in the United States.' },
      { invention: 'Soft contact lenses', detail: 'Hydrogel lenses, famously prototyped on a children’s construction kit, 1961.', inventor: 'Otto Wichterle', place: 'Prague, Czechoslovakia', fact: 'He spun the first lenses on a Merkur toy set at his kitchen table.' },
    ],
  },
  {
    id: 'mi07',
    title: 'Down Under Pioneers',
    pairs: [
      { invention: 'CPAP for sleep apnoea', detail: 'A mask and air pump that keeps the airway open during sleep, 1980.', inventor: 'Colin Sullivan', place: 'Sydney, Australia', fact: 'His invention led to the founding of ResMed.' },
      { invention: 'Spray-on skin', detail: 'A patient’s own cells sprayed onto burns to speed healing, 1990s.', inventor: 'Fiona Wood & Marie Stoner', place: 'Perth, Australia', fact: 'It was used on victims of the 2002 Bali bombings.' },
      { invention: 'Royal Flying Doctor Service', detail: 'Doctors delivered by aeroplane to remote communities, 1928.', inventor: 'John Flynn', place: 'Cloncurry, Australia', fact: 'He appears on the Australian $20 note.' },
      { invention: 'The CSIRO Wi-Fi patent', detail: 'Technology from radio astronomy that made fast wireless networking possible.', inventor: 'John O’Sullivan', place: 'Sydney, Australia', fact: 'His CSIRO team’s patent earned hundreds of millions of dollars in licensing.' },
      { invention: 'Early artificial pacemaker', detail: 'A device used to revive a newborn’s heart, 1926.', inventor: 'Mark Lidwill', place: 'Sydney, Australia', fact: 'He worked with physicist Edgar Booth at Crown Street Women’s Hospital.' },
    ],
  },
  {
    id: 'mi08',
    title: 'Famous Patent Names',
    pairs: [
      { invention: 'The first patent granted in the United States', detail: 'A process for making potash, 1790.', inventor: 'Samuel Hopkins', place: 'United States', fact: 'It was signed by George Washington.' },
      { invention: 'Telephone patent', detail: 'US Patent No. 174,465, 1876.', inventor: 'Alexander Graham Bell', place: 'Boston, United States', fact: 'It has been called one of the most valuable patents ever issued.' },
      { invention: 'Carbon-filament light bulb patent', detail: 'A long-lasting incandescent lamp, patented 1880.', inventor: 'Thomas Edison', place: 'New Jersey, United States', fact: 'He held more than 1,000 US patents.' },
      { invention: 'Special relativity — written by a patent examiner', detail: 'Groundbreaking physics papers of 1905, written by a clerk in a patent office.', inventor: 'Albert Einstein', place: 'Bern, Switzerland', fact: 'He was a “technical expert, third class” at the Swiss Patent Office.' },
      { invention: '355 patents and an international prize', detail: 'An inventor whose fortune funded awards for peace and science.', inventor: 'Alfred Nobel', place: 'Sweden', fact: 'His best-known patent was for dynamite, in 1867.' },
    ],
  },
  {
    id: 'mi09',
    title: 'More Medical Marvels',
    pairs: [
      { invention: 'Obstetric ultrasound', detail: 'Ultrasound used to image a fetus, published 1958.', inventor: 'Ian Donald', place: 'Glasgow, United Kingdom', fact: 'He adapted an industrial flaw detector used on ship hulls.' },
      { invention: 'Starr–Edwards heart valve', detail: 'The first commercially successful mechanical heart valve, 1960.', inventor: 'Albert Starr & Lowell Edwards', place: 'Portland, United States', fact: 'A surgeon and a retired engineer teamed up to design it.' },
      { invention: 'BCG tuberculosis vaccine', detail: 'First given to humans in 1921.', inventor: 'Albert Calmette & Camille Guérin', place: 'France', fact: 'BCG stands for Bacillus Calmette–Guérin.' },
      { invention: 'External cardiac pacemaker prototype', detail: 'A bulky, mains-powered pacemaker demonstrated in 1950.', inventor: 'John Hopps', place: 'Toronto, Canada', fact: 'He worked with surgeons Wilfred Bigelow and John Callaghan.' },
      { invention: 'Human electroencephalogram (EEG)', detail: 'The first recording of human brain waves, 1924.', inventor: 'Hans Berger', place: 'Jena, Germany', fact: 'The “alpha wave” was once called the Berger wave.' },
    ],
  },
  {
    id: 'mi10',
    title: 'Grab Bag',
    pairs: [
      { invention: 'Iron lung', detail: 'A negative-pressure ventilator that helped polio patients breathe, 1928.', inventor: 'Philip Drinker & Louis Agassiz Shaw', place: 'Boston, United States', fact: 'They built it at Harvard.' },
      { invention: 'Short clinical thermometer', detail: 'A pocket thermometer that read in five minutes instead of twenty, 1867.', inventor: 'Thomas Clifford Allbutt', place: 'Leeds, United Kingdom', fact: 'Earlier clinical thermometers were about 30 cm long.' },
      { invention: 'Electric wheelchair', detail: 'A practical powered wheelchair for injured veterans, 1950s.', inventor: 'George Klein', place: 'Ottawa, Canada', fact: 'He developed it at the National Research Council of Canada.' },
      { invention: 'In vitro fertilisation (IVF)', detail: 'The world’s first IVF baby was born in 1978.', inventor: 'Robert Edwards & Patrick Steptoe', place: 'Oldham, United Kingdom', fact: 'Edwards received the 2010 Nobel Prize in Medicine.' },
      { invention: 'Electron microscope', detail: 'Magnetic lenses and electrons instead of light, 1931.', inventor: 'Ernst Ruska & Max Knoll', place: 'Berlin, Germany', fact: 'Ruska received the Nobel Prize in Physics in 1986.' },
    ],
  },
  {
    id: 'mi11',
    title: 'Under the Microscope',
    pairs: [
      { invention: 'Microscope observations of bacteria', detail: 'Tiny living ‘animalcules’ seen through a single-lens microscope in the 1670s.', inventor: 'Antonie van Leeuwenhoek', place: 'Delft, Netherlands', fact: 'He ground his own lenses and kept his methods secret.' },
      { invention: 'Polymerase chain reaction (PCR)', detail: 'A way to copy a stretch of DNA millions of times, 1983.', inventor: 'Kary Mullis', place: 'California, United States', fact: 'He said the idea came to him on a night drive; it won the 1993 Nobel Prize in Chemistry.' },
      { invention: 'Double-helix structure of DNA', detail: 'The twisted-ladder shape of the molecule of heredity, 1953.', inventor: 'James Watson & Francis Crick', place: 'Cambridge, United Kingdom', fact: 'Their model relied on an X-ray image, ‘Photo 51’, made in Rosalind Franklin’s lab.' },
      { invention: 'Gram stain', detail: 'A dye test that sorts bacteria into two big groups, 1884.', inventor: 'Hans Christian Gram', place: 'Berlin, Germany', fact: 'Labs still use it every day to help choose antibiotics.' },
      { invention: 'Identifying the tuberculosis bacterium', detail: 'Proof of the germ behind TB, announced on 24 March 1882.', inventor: 'Robert Koch', place: 'Berlin, Germany', fact: 'World TB Day is held on the anniversary of the announcement.' },
    ],
  },
  {
    id: 'mi12',
    title: 'Australian Breakthroughs',
    pairs: [
      { invention: 'Grey-scale ultrasound imaging', detail: 'Showing soft tissue in shades of grey rather than black and white, 1969.', inventor: 'George Kossoff, David Robinson & William Garrett', place: 'Sydney, Australia', fact: 'Their Octoson scanner had patients lie over a tank of warm water.' },
      { invention: 'Turning penicillin into a medicine', detail: 'Purifying the mould extract and proving it worked in patients, early 1940s.', inventor: 'Howard Florey', place: 'Oxford, United Kingdom', fact: 'Born in Adelaide, he shared the 1945 Nobel Prize and later appeared on the $50 note.' },
      { invention: 'Lithium treatment for bipolar disorder', detail: 'The first use of lithium salts to calm mania, 1949.', inventor: 'John Cade', place: 'Melbourne, Australia', fact: 'He did his early experiments in a disused hospital kitchen at Bundoora.' },
      { invention: 'Atomic absorption spectroscopy', detail: 'Measuring tiny amounts of metals by the light they absorb, 1950s.', inventor: 'Alan Walsh', place: 'Melbourne, Australia', fact: 'Developed at CSIRO, it’s used worldwide to test blood for lead.' },
      { invention: 'Helicobacter pylori as a cause of ulcers', detail: 'Showing that a bacterium, not stress, causes most stomach ulcers, 1982.', inventor: 'Barry Marshall & Robin Warren', place: 'Perth, Australia', fact: 'One of them drank a culture of the bacteria to prove it; they won the 2005 Nobel Prize.' },
    ],
  },
  {
    id: 'mi13',
    title: 'Tools of the Trade',
    pairs: [
      { invention: 'Surgical stapler', detail: 'A device to close the stomach with rows of wire staples, 1908.', inventor: 'Hümér Hültl', place: 'Budapest, Hungary', fact: 'It was heavy and slow to load, but it led to the staplers used in theatres today.' },
      { invention: 'Keyhole removal of the appendix', detail: 'The first laparoscopic appendectomy, 1980.', inventor: 'Kurt Semm', place: 'Kiel, Germany', fact: 'Many surgeons dismissed the idea at the time; it’s now routine.' },
      { invention: 'Electrosurgical unit', detail: 'A high-frequency current that cuts tissue and seals bleeding vessels, 1926.', inventor: 'William Bovie', place: 'Boston, United States', fact: 'Surgeons still often call an electrocautery pen by his name.' },
      { invention: 'Rubber surgical gloves', detail: 'Thin rubber gloves made for theatre staff, 1889.', inventor: 'William Halsted', place: 'Baltimore, United States', fact: 'They were first made for his scrub nurse, Caroline Hampton, whose hands reacted to disinfectant.' },
      { invention: 'Local anaesthesia for eye surgery', detail: 'Numbing the eye with cocaine drops, 1884.', inventor: 'Carl Koller', place: 'Vienna, Austria', fact: 'He tested it on a frog, then on his own eye.' },
    ],
  },
  {
    id: 'mi14',
    title: 'Breath & Blood',
    pairs: [
      { invention: 'Hospital blood bank', detail: 'Storing donated blood so it’s ready when needed, 1937.', inventor: 'Bernard Fantus', place: 'Chicago, United States', fact: 'He coined the term ‘blood bank’.' },
      { invention: 'Spirometer', detail: 'A device to measure how much air the lungs can hold, 1846.', inventor: 'John Hutchinson', place: 'London, United Kingdom', fact: 'He also coined the term ‘vital capacity’.' },
      { invention: 'Bird Mark 7 respirator', detail: 'A low-cost, mass-produced ventilator, 1958.', inventor: 'Forrest Bird', place: 'California, United States', fact: 'Its green plastic case became a familiar sight in hospitals.' },
      { invention: 'Intensive care unit', detail: 'A dedicated ward for patients needing round-the-clock breathing support, 1953.', inventor: 'Bjørn Ibsen', place: 'Copenhagen, Denmark', fact: 'In the 1952 polio epidemic, medical students hand-ventilated patients for weeks.' },
      { invention: 'Heparin', detail: 'Isolating a natural anticoagulant that stops blood clotting, 1916.', inventor: 'Jay McLean', place: 'Baltimore, United States', fact: 'He was a second-year medical student at the time.' },
    ],
  },
  {
    id: 'mi15',
    title: 'Seeing & Hearing',
    pairs: [
      { invention: 'Ophthalmoscope', detail: 'A mirror device for looking at the retina, 1851.', inventor: 'Hermann von Helmholtz', place: 'Königsberg, Prussia', fact: 'He was also one of the great physicists of the 19th century.' },
      { invention: 'LASIK laser eye surgery', detail: 'Reshaping the cornea under a thin flap with a laser, 1990.', inventor: 'Ioannis Pallikaris', place: 'Heraklion, Greece', fact: 'It’s now among the most common elective operations in the world.' },
      { invention: 'Six-dot tactile reading code', detail: 'Letters made of raised dots read by touch, 1824.', inventor: 'Louis Braille', place: 'Paris, France', fact: 'He was 15 when he devised it, after losing his sight as a child.' },
      { invention: 'Intraocular lens', detail: 'A plastic lens implanted after cataract surgery, 1949.', inventor: 'Harold Ridley', place: 'London, United Kingdom', fact: 'He noticed that splinters of Perspex in wartime pilots’ eyes caused no reaction.' },
      { invention: 'Electric hearing aid', detail: 'The Akouphone, an early battery-powered hearing aid, 1898.', inventor: 'Miller Reese Hutchison', place: 'Alabama, United States', fact: 'He later worked as chief engineer for Thomas Edison.' },
    ],
  },
  {
    id: 'mi16',
    title: 'Medicine Cabinet',
    pairs: [
      { invention: 'Chemotherapy with nitrogen mustard', detail: 'The first drug treatment shown to shrink a cancer, 1942.', inventor: 'Louis Goodman & Alfred Gilman', place: 'Connecticut, United States', fact: 'The work grew out of wartime research on chemical weapons.' },
      { invention: 'Oral contraceptive pill', detail: 'A daily hormone tablet to prevent pregnancy, approved in 1960.', inventor: 'Gregory Pincus & John Rock', place: 'Massachusetts, United States', fact: 'It became available in Australia in 1961.' },
      { invention: 'Beta blockers', detail: 'Drugs such as propranolol that slow the heart and lower blood pressure, 1960s.', inventor: 'James Black', place: 'United Kingdom', fact: 'He won the 1988 Nobel Prize in Medicine.' },
      { invention: 'Statins', detail: 'Cholesterol-lowering drugs first found in a fungus, 1973.', inventor: 'Akira Endo', place: 'Tokyo, Japan', fact: 'He screened thousands of fungal samples to find the first one.' },
      { invention: 'Salvarsan', detail: 'The ‘magic bullet’ treatment for syphilis, 1909.', inventor: 'Paul Ehrlich & Sahachiro Hata', place: 'Frankfurt, Germany', fact: 'It was compound number 606 in their search.' },
    ],
  },
  {
    id: 'mi17',
    title: 'Spare Parts',
    pairs: [
      { invention: 'Kidney transplant', detail: 'A successful organ transplant between identical twins, 1954.', inventor: 'Joseph Murray', place: 'Boston, United States', fact: 'He won the 1990 Nobel Prize in Medicine.' },
      { invention: 'Permanent artificial heart implant', detail: 'A mechanical heart implanted in dentist Barney Clark, 1982.', inventor: 'Robert Jarvik', place: 'Salt Lake City, United States', fact: 'The patient lived for 112 days.' },
      { invention: 'Titanium dental implants', detail: 'Discovering that bone fuses with titanium (osseointegration), 1950s–60s.', inventor: 'Per-Ingvar Brånemark', place: 'Gothenburg, Sweden', fact: 'His first patient kept the implants for over 40 years.' },
      { invention: 'Total condylar knee replacement', detail: 'A knee implant design that became the model for modern ones, 1970s.', inventor: 'John Insall', place: 'New York, United States', fact: 'Variations of the design are still used today.' },
      { invention: 'Modern CPR', detail: 'Mouth-to-mouth breathing combined with chest compressions, 1950s–60s.', inventor: 'Peter Safar', place: 'Baltimore, United States', fact: 'He helped develop the Resusci Anne training mannequin.' },
    ],
  },
  {
    id: 'mi18',
    title: 'Measure Up',
    pairs: [
      { invention: 'Mercury thermometer', detail: 'A reliable mercury-in-glass thermometer with its own scale, 1714.', inventor: 'Daniel Gabriel Fahrenheit', place: 'Amsterdam, Netherlands', fact: 'He set his scale using freezing brine and body temperature.' },
      { invention: 'Glasgow Coma Scale', detail: 'A score from 3 to 15 for how conscious a patient is, 1974.', inventor: 'Graham Teasdale & Bryan Jennett', place: 'Glasgow, United Kingdom', fact: 'Paramedics and emergency departments around the world still use it.' },
      { invention: 'Newborn health score', detail: 'A quick 0–10 check of a baby’s heart rate, breathing, tone, reflexes and colour, 1952.', inventor: 'Virginia Apgar', place: 'New York, United States', fact: 'Each letter of her surname was later used as a memory aid for the five checks.' },
      { invention: 'Body mass index', detail: 'Weight divided by height squared, 1830s.', inventor: 'Adolphe Quetelet', place: 'Brussels, Belgium', fact: 'He was an astronomer and statistician, not a doctor.' },
      { invention: 'Portable 24-hour heart monitor', detail: 'A wearable recorder that tracks the heart through a normal day, 1950s.', inventor: 'Norman Holter', place: 'Montana, United States', fact: 'Early versions weighed about 40 kg and had to be worn as a backpack.' },
    ],
  },
  {
    id: 'mi19',
    title: 'Clean & Safe',
    pairs: [
      { invention: 'Handwashing in maternity wards', detail: 'Chlorine handwashing that cut deaths from childbed fever, 1847.', inventor: 'Ignaz Semmelweis', place: 'Vienna, Austria', fact: 'Many doctors rejected his findings during his lifetime.' },
      { invention: 'Modern hospital nursing and hygiene', detail: 'Clean, well-run wards for wounded soldiers in the Crimean War, 1854.', inventor: 'Florence Nightingale', place: 'Scutari, Ottoman Empire', fact: 'She was also a pioneer of statistical charts.' },
      { invention: 'Autoclave', detail: 'A steam pressure chamber that sterilises instruments, 1879.', inventor: 'Charles Chamberland', place: 'Paris, France', fact: 'He worked in Louis Pasteur’s laboratory.' },
      { invention: 'Surgical face mask', detail: 'A gauze mask worn while operating, 1897.', inventor: 'Jan Mikulicz-Radecki', place: 'Breslau, Germany (now Wrocław, Poland)', fact: 'He wore one after research showed droplets from talking could carry germs.' },
      { invention: 'Tracing cholera to a water pump', detail: 'Mapping cholera deaths around a Soho street pump, 1854.', inventor: 'John Snow', place: 'London, United Kingdom', fact: 'The pump handle was removed and he’s now seen as a founder of epidemiology.' },
    ],
  },
  {
    id: 'mi20',
    title: 'Modern Marvels',
    pairs: [
      { invention: 'CRISPR gene editing', detail: 'A programmable way to cut DNA at a chosen spot, 2012.', inventor: 'Jennifer Doudna & Emmanuelle Charpentier', place: 'Berkeley, United States', fact: 'They shared the 2020 Nobel Prize in Chemistry.' },
      { invention: 'mRNA vaccine technology', detail: 'Modified RNA that the body tolerates, making mRNA vaccines possible, 2005.', inventor: 'Katalin Karikó & Drew Weissman', place: 'Philadelphia, United States', fact: 'Their work underpinned COVID-19 vaccines and won the 2023 Nobel Prize.' },
      { invention: 'Insulin pump', detail: 'A device that delivers insulin continuously, 1963.', inventor: 'Arnold Kadish', place: 'Los Angeles, United States', fact: 'The first version was worn as a backpack.' },
      { invention: 'Deep brain stimulation', detail: 'Implanted electrodes that ease Parkinson’s tremors, 1987.', inventor: 'Alim-Louis Benabid', place: 'Grenoble, France', fact: 'It has since been used in hundreds of thousands of patients.' },
      { invention: 'Optical coherence tomography', detail: 'Cross-section images of the retina made with light, 1991.', inventor: 'James Fujimoto & David Huang', place: 'Massachusetts, United States', fact: 'Eye clinics around the world now use it every day.' },
    ],
  },
];

export const generalInventors: InventorsPuzzle[] = [
  {
    id: 'gi01',
    title: 'Ancient & Early',
    pairs: [
      { invention: 'Papermaking', detail: 'Bark, hemp and rags turned into writing sheets, around 105 AD.', inventor: 'Cai Lun', place: 'China', fact: 'He was an official at the Han dynasty court.' },
      { invention: 'Movable-type printing press', detail: 'Mass-produced a famous 42-line Bible, around 1450.', inventor: 'Johannes Gutenberg', place: 'Mainz, Germany', fact: 'Fewer than 50 of his Bibles survive.' },
      { invention: 'Telescope', detail: 'The first known patent application for a “seeing tube”, 1608.', inventor: 'Hans Lipperhey', place: 'Middelburg, Netherlands', fact: 'He was a spectacle-maker; his patent was refused.' },
      { invention: 'Seismoscope', detail: 'A bronze vessel that dropped a ball from a dragon’s mouth during an earthquake, 132 AD.', inventor: 'Zhang Heng', place: 'China', fact: 'He was also an astronomer and poet.' },
      { invention: 'Screw pump for raising water', detail: 'A helical screw inside a tube, around the 3rd century BC.', inventor: 'Archimedes', place: 'Syracuse, Sicily', fact: 'Versions are still used to move water and grain today.' },
    ],
  },
  {
    id: 'gi02',
    title: 'Fun & Games',
    pairs: [
      { invention: 'LEGO', detail: 'A wooden-toy workshop that became plastic bricks.', inventor: 'Ole Kirk Christiansen', place: 'Billund, Denmark', fact: 'The name comes from the Danish “leg godt”, meaning “play well”.' },
      { invention: 'Rubik’s Cube', detail: 'A 3×3×3 puzzle first made as a teaching aid, 1974.', inventor: 'Ernő Rubik', place: 'Budapest, Hungary', fact: 'It took him about a month to solve it the first time.' },
      { invention: 'Tetris', detail: 'A falling-block video game, 1984.', inventor: 'Alexey Pajitnov', place: 'Moscow, Soviet Union', fact: 'The name blends “tetra” and tennis, his favourite sport.' },
      { invention: 'Trivial Pursuit', detail: 'A trivia board game with pie-shaped wedges, 1979.', inventor: 'Chris Haney & Scott Abbott', place: 'Montreal, Canada', fact: 'They came up with it while playing Scrabble.' },
      { invention: 'Basketball', detail: 'Peach baskets nailed to a gym balcony, 1891.', inventor: 'James Naismith', place: 'Springfield, United States', fact: 'The original rules listed just 13 points.' },
    ],
  },
  {
    id: 'gi03',
    title: 'On the Move',
    pairs: [
      { invention: 'Petrol-powered automobile', detail: 'The Patent-Motorwagen, 1886.', inventor: 'Karl Benz', place: 'Mannheim, Germany', fact: 'His wife Bertha made the first long-distance drive in it.' },
      { invention: 'Powered aeroplane flight', detail: 'Twelve seconds in the air in December 1903.', inventor: 'Orville & Wilbur Wright', place: 'Kitty Hawk, United States', fact: 'The brothers ran a bicycle shop.' },
      { invention: 'Hovercraft', detail: 'A vehicle riding on a cushion of air, patented 1955.', inventor: 'Christopher Cockerell', place: 'United Kingdom', fact: 'His first experiment used a cat-food tin and a coffee tin.' },
      { invention: 'Jet boat', detail: 'Propelled by a water jet, for shallow rivers, 1954.', inventor: 'Bill Hamilton', place: 'Canterbury, New Zealand', fact: 'A jet boat later travelled up the Ganges.' },
      { invention: 'The ute (coupé utility)', detail: 'A car in front, a tray in the back, 1934.', inventor: 'Lewis Bandt', place: 'Geelong, Australia', fact: 'A farmer’s wife wrote to Ford asking for a car to go to church in and carry pigs to market.' },
    ],
  },
  {
    id: 'gi04',
    title: 'Kitchen Table',
    pairs: [
      { invention: 'Instant noodles', detail: 'Flash-fried noodles ready in minutes, 1958.', inventor: 'Momofuku Ando', place: 'Osaka, Japan', fact: 'He also invented Cup Noodles, in 1971.' },
      { invention: 'Espresso machine', detail: 'A steam-driven machine for brewing coffee in bulk, patented 1884.', inventor: 'Angelo Moriondo', place: 'Turin, Italy', fact: 'He only built a few machines for his own cafés.' },
      { invention: 'Milk chocolate', detail: 'Chocolate made with condensed milk, 1875.', inventor: 'Daniel Peter', place: 'Vevey, Switzerland', fact: 'He used condensed milk made by his neighbour Henri Nestlé.' },
      { invention: 'Vegemite', detail: 'A dark, salty yeast-extract spread, 1922.', inventor: 'Cyril Callister', place: 'Melbourne, Australia', fact: 'It was made from leftover brewer’s yeast.' },
      { invention: 'Microwave oven', detail: 'Discovered when a chocolate bar melted near a radar set, 1945.', inventor: 'Percy Spencer', place: 'Massachusetts, United States', fact: 'The first microwave oven stood nearly 1.8 m tall.' },
    ],
  },
  {
    id: 'gi05',
    title: 'Bright Sparks',
    pairs: [
      { invention: 'Dynamite', detail: 'Nitroglycerine stabilised in absorbent earth, patented 1867.', inventor: 'Alfred Nobel', place: 'Sweden', fact: 'His fortune funds the Nobel Prizes.' },
      { invention: 'Periodic table', detail: 'Elements ordered with gaps left for undiscovered ones, 1869.', inventor: 'Dmitri Mendeleev', place: 'St Petersburg, Russia', fact: 'Element 101, mendelevium, is named after him.' },
      { invention: 'World Wide Web', detail: 'A proposal for linked hypertext documents, 1989.', inventor: 'Tim Berners-Lee', place: 'CERN, Geneva', fact: 'His boss scribbled “Vague but exciting” on the proposal.' },
      { invention: 'Linux kernel', detail: 'A free operating-system kernel announced by a student in 1991.', inventor: 'Linus Torvalds', place: 'Helsinki, Finland', fact: 'He described it as “just a hobby, won’t be big”.' },
      { invention: 'AC induction motor', detail: 'An electric motor driven by alternating current, patented 1888.', inventor: 'Nikola Tesla', place: 'United States', fact: 'The SI unit of magnetic flux density is named after him.' },
    ],
  },
  {
    id: 'gi06',
    title: 'Around the House',
    pairs: [
      { invention: 'Hills Hoist', detail: 'A height-adjustable rotary clothesline, 1945.', inventor: 'Lance Hill', place: 'Adelaide, Australia', fact: 'He built the first one for his wife in their backyard.' },
      { invention: 'Lawn mower', detail: 'A reel mower inspired by a cloth-trimming machine, 1830.', inventor: 'Edwin Budding', place: 'Stroud, United Kingdom', fact: 'He reportedly tested it at night so neighbours wouldn’t laugh.' },
      { invention: 'Velcro', detail: 'Hook-and-loop fastener inspired by burrs on a dog’s fur; patented 1955.', inventor: 'George de Mestral', place: 'Switzerland', fact: 'The name blends the French “velours” (velvet) and “crochet” (hook).' },
      { invention: 'Bubble wrap', detail: 'Originally meant to be textured wallpaper, 1957.', inventor: 'Alfred Fielding & Marc Chavannes', place: 'New Jersey, United States', fact: 'Its first big customer was IBM.' },
      { invention: 'Karaoke machine', detail: 'A machine that played backing tracks for singers, 1971.', inventor: 'Daisuke Inoue', place: 'Kobe, Japan', fact: 'He never patented it.' },
    ],
  },
  {
    id: 'gi07',
    title: 'Signals & Sounds',
    pairs: [
      { invention: 'Gramophone', detail: 'Played flat discs instead of cylinders, 1887.', inventor: 'Emile Berliner', place: 'Washington, D.C., United States', fact: 'Flat discs could be mass-produced far more easily than cylinders.' },
      { invention: 'Television (first public demonstration)', detail: 'Moving images of faces shown to the public, January 1926.', inventor: 'John Logie Baird', place: 'London, United Kingdom', fact: 'His first test subject was a ventriloquist’s dummy.' },
      { invention: 'Telephone', detail: 'Patented in 1876: “Mr Watson, come here.”', inventor: 'Alexander Graham Bell', place: 'Boston, United States', fact: 'He was born in Edinburgh.' },
      { invention: 'QR code', detail: 'A square barcode designed to track car parts, 1994.', inventor: 'Masahiro Hara', place: 'Japan', fact: 'The pattern was inspired by the game Go.' },
      { invention: 'Black box flight recorder', detail: 'A crash-proof recorder of cockpit sounds and flight data, 1950s.', inventor: 'David Warren', place: 'Melbourne, Australia', fact: 'His father died in a 1934 plane crash.' },
    ],
  },
  {
    id: 'gi08',
    title: 'Science Stars',
    pairs: [
      { invention: 'Phonograph', detail: 'Recorded and played back sound on a tinfoil cylinder, 1877.', inventor: 'Thomas Edison', place: 'Menlo Park, United States', fact: 'The first recording was “Mary had a little lamb”.' },
      { invention: 'Electric battery (voltaic pile)', detail: 'Stacked zinc and copper discs separated by brine-soaked cloth, 1800.', inventor: 'Alessandro Volta', place: 'Italy', fact: 'The volt is named after him.' },
      { invention: 'Separate condenser for steam engines', detail: 'An improvement that made steam engines far more efficient, 1769 patent.', inventor: 'James Watt', place: 'Scotland, United Kingdom', fact: 'The watt is named after him.' },
      { invention: 'First handheld mobile phone call', detail: 'Made on a Manhattan street in 1973.', inventor: 'Martin Cooper', place: 'New York, United States', fact: 'He worked for Motorola and called a rival at Bell Labs.' },
      { invention: 'Bifocal spectacles', detail: 'Two lenses in one frame for near and far vision, 1780s.', inventor: 'Benjamin Franklin', place: 'United States', fact: 'He also invented the lightning rod.' },
    ],
  },
  {
    id: 'gi09',
    title: 'Desk Drawer',
    pairs: [
      { invention: 'Paper notepad', detail: 'Sheets glued at one edge into a tear-off pad, 1902.', inventor: 'J.A. Birchall', place: 'Launceston, Australia', fact: 'Before this, writing paper was sold in loose sheets.' },
      { invention: 'Post-it notes', detail: 'A “failed” weak adhesive found its perfect use, launched 1980.', inventor: 'Spencer Silver & Art Fry', place: 'Minnesota, United States', fact: 'Fry wanted bookmarks that wouldn’t fall out of his hymn book.' },
      { invention: 'Adhesive postage stamp (Penny Black)', detail: 'A prepaid stamp featuring Queen Victoria, 1840.', inventor: 'Rowland Hill', place: 'United Kingdom', fact: 'Before this, the recipient usually paid the postage.' },
      { invention: 'Bluetooth', detail: 'Short-range wireless named after a Viking king, 1994.', inventor: 'Jaap Haartsen', place: 'Lund, Sweden', fact: 'He developed it while working at Ericsson.' },
      { invention: 'Ballpoint pen', detail: 'A pen using quick-drying newspaper ink and a rolling ball, 1938.', inventor: 'László Bíró', place: 'Hungary', fact: 'In many countries a ballpoint is still called a “biro”.' },
    ],
  },
  {
    id: 'gi10',
    title: 'Grab Bag',
    pairs: [
      { invention: 'Electric drill', detail: 'Patented for drilling rock and coal, 1889.', inventor: 'Arthur James Arnot', place: 'Melbourne, Australia', fact: 'Portable handheld versions followed in the 1890s.' },
      { invention: 'Commercial bungee jumping', detail: 'The world’s first permanent commercial bungee site opened in 1988.', inventor: 'AJ Hackett', place: 'Queenstown, New Zealand', fact: 'He once jumped from the Eiffel Tower to promote the sport.' },
      { invention: 'Spotify', detail: 'A music-streaming service launched in 2008.', inventor: 'Daniel Ek & Martin Lorentzon', place: 'Stockholm, Sweden', fact: 'It was built as a legal alternative to music piracy.' },
      { invention: 'Zorbing', detail: 'Rolling downhill inside a giant transparent ball, 1994.', inventor: 'Andrew Akers & Dwane van der Sluis', place: 'Auckland, New Zealand', fact: '“Zorb” entered the Oxford English Dictionary in 2001.' },
      { invention: 'Running machine (draisine)', detail: 'A two-wheeled, pedal-less ancestor of the bicycle, 1817.', inventor: 'Karl Drais', place: 'Mannheim, Germany', fact: 'Riders pushed along the ground with their feet.' },
    ],
  },
];
