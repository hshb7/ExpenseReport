export type ExpenseCategory = 'airfare' | 'lodging' | 'meals' | 'transportation' | 'phone' | 'mileage' | 'other';

interface CategoryRule {
  keywords: string[];
  category: ExpenseCategory;
}

const rules: CategoryRule[] = [
  {
    keywords: ['airline', 'airlines', 'flight', 'airfare', 'boarding pass', 'american airlines',
      'delta', 'united', 'southwest', 'jetblue', 'frontier', 'spirit', 'alaska air',
      'CLT', 'MCO', 'LAX', 'JFK', 'ORD', 'ATL', 'DFW', 'SFO', 'SEA', 'MIA'],
    category: 'airfare',
  },
  {
    keywords: ['hotel', 'hilton', 'marriott', 'hyatt', 'airbnb', 'lodging', 'inn', 'motel',
      'residence', 'suites', 'hampton', 'holiday inn', 'best western', 'comfort inn'],
    category: 'lodging',
  },
  {
    keywords: ['uber eats', 'doordash', 'grubhub', 'restaurant', 'cafe', 'coffee',
      'starbucks', 'mcdonald', 'chipotle', 'panera', 'chick-fil-a', 'subway',
      'dining', 'food', 'meal', 'breakfast', 'lunch', 'dinner', 'pizza', 'burger',
      'delivery fee', 'tip for'],
    category: 'meals',
  },
  {
    keywords: ['uber', 'lyft', 'taxi', 'cab', 'ride', 'transit', 'metro', 'bus',
      'rental car', 'hertz', 'enterprise', 'avis', 'parking', 'toll',
      'uber trip', 'trip fare'],
    category: 'transportation',
  },
  {
    keywords: ['phone', 'verizon', 'at&t', 't-mobile', 'sprint', 'cellular', 'mobile plan'],
    category: 'phone',
  },
  {
    keywords: ['mileage', 'miles driven', 'odometer', 'personal vehicle'],
    category: 'mileage',
  },
];

export function categorizeExpense(description: string, senderHint?: ExpenseCategory): ExpenseCategory {
  const lower = description.toLowerCase();

  // Check meals-related keywords first (before transportation) to handle Uber Eats correctly
  for (const rule of rules) {
    if (rule.category === 'meals') {
      for (const keyword of rule.keywords) {
        if (lower.includes(keyword.toLowerCase())) {
          return 'meals';
        }
      }
    }
  }

  // Then check other categories
  for (const rule of rules) {
    if (rule.category === 'meals') continue;
    for (const keyword of rule.keywords) {
      if (lower.includes(keyword.toLowerCase())) {
        return rule.category;
      }
    }
  }

  // Fall back to sender hint if provided
  if (senderHint) return senderHint;

  return 'other';
}
