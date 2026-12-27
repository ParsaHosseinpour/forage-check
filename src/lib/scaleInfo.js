export const SCALE_INFO = {
  nutriscore: {
    id: 'nutriscore',
    title: 'Nutri-Score (A–E)',
    description:
      'Nutri-Score summarizes a product’s nutritional profile per 100 g or 100 ml from A (more favorable balance of fiber, protein, and fruit/veg) to E (higher sugar, saturated fat, salt, or calories). It is an objective comparison tool across similar groceries—not a medical recommendation or personal verdict.',
    legend: [
      { key: 'a', badge: 'A', label: 'Most favorable', bg: '#1E6B3E', fg: '#FFFFFF' },
      { key: 'b', badge: 'B', label: 'Favorable', bg: '#6DA843', fg: '#FFFFFF' },
      { key: 'c', badge: 'C', label: 'Middle', bg: '#FFD23F', fg: '#2B2118' },
      { key: 'd', badge: 'D', label: 'Less favorable', bg: '#F28A1E', fg: '#2B2118' },
      { key: 'e', badge: 'E', label: 'Least favorable', bg: '#D8321F', fg: '#FFFFFF' },
    ],
  },
  nova: {
    id: 'nova',
    title: 'NOVA groups (1–4)',
    description:
      'NOVA classifies foods from 1 (unprocessed or minimally processed) to 4 (ultra-processed industrial formulations) based on how much they are altered from whole ingredients. It describes processing level only and is not a medical judgment on whether an item is good or bad for you.',
    legend: [
      { key: '1', badge: '1', label: 'Unprocessed or minimally processed', bg: '#1E6B3E', fg: '#FFFFFF' },
      { key: '2', badge: '2', label: 'Processed culinary ingredient', bg: '#FFD23F', fg: '#2B2118' },
      { key: '3', badge: '3', label: 'Processed food', bg: '#F28A1E', fg: '#2B2118' },
      { key: '4', badge: '4', label: 'Ultra-processed food', bg: '#D8321F', fg: '#FFFFFF' },
    ],
  },
}
