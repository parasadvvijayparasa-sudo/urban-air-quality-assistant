/**
 * Plain-English fallback generators used when GEMINI_API_KEY is missing
 * or if the upstream API fails. Written in simple, everyday 5th-grade English.
 */

const PROFILE_TIMING = {
  'Children at Home':
    'Let kids go out only between 1:00 PM and 4:00 PM, and skip early-morning outdoor play in thick fog.',
  'Older Parents / Grandparents':
    'Move morning walks indoors or wait until 2:00 PM to 4:00 PM when the afternoon sun clears some smog.',
  'Breathing Issues / Asthma':
    'Stay inside before 12:30 PM, keep your inhaler close by, and check the air number before stepping out.',
  'Healthy Adults Only':
    'Do your outdoor errands between 1:00 PM and 4:30 PM when the afternoon sun helps clear the air.',
};

const MASK_ADVICE = {
  'Children at Home':
    'Give kids a snug, child-size N95 mask for school rides instead of a loose cloth mask.',
  'Older Parents / Grandparents':
    'Wear a soft, comfortable N95 mask on short trips outside so dust and smoke do not hurt your throat.',
  'Breathing Issues / Asthma':
    'Wear a tight-fitting N95 mask every time you step outside to block tiny dust and smoke.',
  'Healthy Adults Only':
    'Keep a clean N95 mask in your bag for busy roads and dusty street corners.',
};

const CO2_SAVED_BY_COMMUTE = {
  Car: 3.4,
  'Bike / Scooter': 2.1,
  'Bus / Metro': 1.6,
  'Stay at Home': 1.4,
};

function buildCommuteSwapCard({ cityLabel, commute, aqi, aqiLabel }) {
  const templates = {
    Car: {
      title: 'Finish Car Trips Together',
      action: `In ${cityLabel}, combine errands into one trip or share a ride, and press the inside-air button on your car AC.`,
      impactBadge: '~2.8 kg CO2 saved',
      whyItWorks:
        'Fewer car trips mean less car smoke, and the inside-air button keeps smoky road air out of your car.',
      icon: 'train',
    },
    'Bike / Scooter': {
      title: 'Take Bus or Metro Today',
      action: `On ${aqiLabel} (${aqi}) days in ${cityLabel}, ride a closed bus or metro instead of a bike, or wear an N95 under your helmet.`,
      impactBadge: '~45% less bad air',
      whyItWorks:
        'Bike riders breathe in much more car and truck smoke right at tailpipe height than people inside a bus or train.',
      icon: 'mask',
    },
    'Bus / Metro': {
      title: 'Mask Up on Short Walks',
      action: `Take covered walkways in ${cityLabel} and wear an N95 mask while walking along busy main roads to the station.`,
      impactBadge: '~32% less bad air',
      whyItWorks:
        'Road dust and bus smoke are thickest right next to big streets, so a mask keeps that dirt out of your lungs.',
      icon: 'train',
    },
    'Stay at Home': {
      title: 'Combine Daily Car Errands',
      action: `Do your grocery and shop runs in ${cityLabel} in one 2:00 PM trip instead of going out morning and evening.`,
      impactBadge: '~1.4 kg CO2 saved',
      whyItWorks:
        'Taking one midday trip skips the heaviest morning smog and burns less fuel.',
      icon: 'clock',
    },
  };

  return (
    templates[commute] || {
      title: 'Travel After Morning Rush',
      action: `Plan your trips in ${cityLabel} after 10:00 AM when morning traffic smoke has started to clear.`,
      impactBadge: '~2.1 kg CO2 saved',
      whyItWorks:
        'Skipping slow traffic jams cuts down on wasted fuel and keeps you out of thick roadside smoke.',
      icon: 'train',
    }
  );
}

function buildIndoorCategory({ cityLabel, isSevere }) {
  return {
    id: 'indoor',
    title: 'Indoor Air Quality Hacks',
    subtitle: 'Easy ways to keep home air clean',
    cards: [
      {
        title: 'Open Windows at 2 PM',
        action: isSevere
          ? `Keep windows shut most of the day in ${cityLabel}, and open them for just 10 minutes around 2:30 PM for fresh air.`
          : `Open two opposite windows for 20 minutes between 2:00 PM and 3:30 PM, then shut them tight.`,
        impactBadge: '~28% cleaner home air',
        whyItWorks:
          'Opening windows only in the warm afternoon lets stale indoor air out without letting morning smog in.',
        icon: 'wind',
      },
      {
        title: 'Wet-Mop Your Floors Daily',
        action:
          'Use a wet mop on floors instead of a dry broom, and wipe dusty window sills with a damp cloth.',
        impactBadge: '~22% less home dust',
        whyItWorks:
          'A dry broom kicks settled dust back into the air you breathe, while a wet mop traps it.',
        icon: 'droplets',
      },
      {
        title: 'Turn On Kitchen Exhaust Fan',
        action:
          'Always switch on your kitchen fan while frying or cooking, and tape a clean filter to a room fan if needed.',
        impactBadge: '~50% less kitchen smoke',
        whyItWorks:
          'Cooking oil smoke fills closed rooms fast, and a fan pushes that smoky air straight outside.',
        icon: 'fan',
      },
    ],
  };
}

function buildSustainableCategory({ cityLabel }) {
  return {
    id: 'sustainable',
    title: 'Sustainable Alternatives',
    subtitle: `Simple green swaps for ${cityLabel}`,
    cards: [
      {
        title: 'Skip Smoke Inside the House',
        action:
          'Swap incense sticks, dhoop, and mosquito coils for window nets, LED diyas, or electric plug-ins.',
        impactBadge: '~30% less home smoke',
        whyItWorks:
          'Burning one incense stick or coil inside a closed room makes as much smoke as busy street traffic.',
        icon: 'leaf',
      },
      {
        title: 'Use a Pressure Cooker More',
        action:
          'Cook more meals with a pressure cooker, steamer, or electric kettle instead of long open-pan frying.',
        impactBadge: '~1.2 kg CO2 saved',
        whyItWorks:
          'Closed pots cook food faster with less gas and keep extra cooking smoke out of your kitchen.',
        icon: 'zap',
      },
      {
        title: "Don't Burn Dry Leaves",
        action: `Never burn dry garden leaves or trash in ${cityLabel}; let leaves rot into soil and sprinkle water before sweeping dust.`,
        impactBadge: '~1.8 kg CO2 saved',
        whyItWorks:
          'Burning dry leaves sends thick, harmful smoke straight into nearby homes and yards.',
        icon: 'leaf',
      },
    ],
  };
}

function estimatePm25Reduction(aqi) {
  if (aqi >= 350) return 48;
  if (aqi >= 250) return 41;
  return 34;
}

/** Build a structured offline action plan tailored to city, profile, commute, and AQI. */
export function buildMockPlan({ city, profile, commute, aqi, aqiLabel }) {
  const cityLabel = (city || '').trim() || 'your town';
  const pm25ReductionPercent = estimatePm25Reduction(aqi);
  const co2SavedKg = CO2_SAVED_BY_COMMUTE[commute] ?? 1.4;

  return {
    summary: {
      pm25ReductionPercent,
      co2SavedKg,
      headline: `Following these simple steps in ${cityLabel} cuts the bad air your family breathes by ~${pm25ReductionPercent}% today.`,
    },
    categories: [
      {
        id: 'routine',
        title: 'Low-Emission Daily Routine',
        subtitle: 'Best times to go outside and travel',
        cards: [
          {
            title: 'Go Out 1 PM to 4 PM',
            action:
              PROFILE_TIMING[profile] ||
              'Do outdoor errands between 1:00 PM and 4:30 PM when the air is cleaner.',
            impactBadge: '~35% less bad air',
            whyItWorks:
              'Warm afternoon sunlight lifts trapped smog higher into the sky so ground air is cleaner.',
            icon: 'sun',
          },
          buildCommuteSwapCard({ cityLabel, commute, aqi, aqiLabel }),
          {
            title: 'Wear a Good N95 Mask',
            action: MASK_ADVICE[profile] || 'Wear a snug N95 mask on busy roads.',
            impactBadge: '~40% less bad air',
            whyItWorks:
              'A tight N95 mask catches tiny smoke and dust bits before you can breathe them in.',
            icon: 'mask',
          },
        ],
      },
      buildIndoorCategory({ cityLabel, isSevere: aqi >= 350 }),
      buildSustainableCategory({ cityLabel }),
    ],
  };
}

const CHAT_REPLY_RULES = [
  {
    keywords: ['play', 'outside', 'walk', '4 pm'],
    reply: ({ city, aqi, aqiLabel, profile }) =>
      aqi >= 350
        ? `At AQI ${aqi} (${aqiLabel}) in ${city}, it is safer to stay indoors today—especially for ${profile} family members. Play indoor games instead, keep windows shut, and wet-mop floors to keep dust down.`
        : `At AQI ${aqi} (${aqiLabel}) in ${city}, the safest time for a short walk or light play is 1:30 PM to 4:00 PM when the sun warms the air. Keep it short (20–30 minutes), stay away from busy roads, and wear an N95 mask if anyone starts coughing.`,
  },
  {
    keywords: ['diy', 'filter', 'purifier', 'box fan'],
    reply: ({ city }) =>
      `You can make an easy home air cleaner in ${city} for cheap: tape a 20×20-inch MERV-13 filter tightly to the back of a normal box fan so all the air gets pulled through the filter. Run it in a closed bedroom on medium speed to trap almost half of the indoor dust and smoke.`,
  },
  {
    keywords: ['mask', 'commute', 'car', 'metro'],
    reply: ({ city, aqi, commute }) =>
      `For your ${commute} in ${city} at AQI ${aqi}, wear a snug N95 or KN95 mask that presses flat over your nose—cloth and thin blue masks let tiny smoke slip right through. If you are in a car, press the inside-air button on your AC so road smoke stays out.`,
  },
  {
    keywords: ['window', 'ventilat', 'mop', 'cook'],
    reply: ({ city, aqi }) =>
      `In ${city} at AQI ${aqi}, keep windows shut in the morning and at night when smoke sits low. Open two windows for 15 minutes around 2:30 PM, run your kitchen fan while cooking, and use a wet mop instead of a dry broom.`,
  },
];

/** Build a plain-English offline chat reply matched to the user's question and context. */
export function buildMockChatReply({ message, context }) {
  const q = (message || '').toLowerCase();
  const resolved = {
    city: context?.city || 'your town',
    aqi: Number(context?.aqi) || 312,
    aqiLabel: context?.aqiLabel || 'Very Poor Air',
    profile: context?.profile || 'General',
    commute: context?.commute || 'Daily Commute',
  };

  const matchedRule = CHAT_REPLY_RULES.find((rule) =>
    rule.keywords.some((keyword) => q.includes(keyword))
  );
  if (matchedRule) return matchedRule.reply(resolved);

  return `For your ${resolved.profile} home in ${resolved.city} at AQI ${resolved.aqi} (${resolved.aqiLabel}): go out only between 1:00 PM and 4:00 PM, wear a tight N95 mask near busy roads, wet-mop floors instead of dry sweeping, and run your kitchen fan when cooking.`;
}
