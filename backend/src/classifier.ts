import type { IssueCategory } from './categories.js'

export type CategorySuggestion = {
  category: IssueCategory
  confidence: number
}

export interface IssueClassifier {
  suggestCategory(image: Buffer): Promise<CategorySuggestion[]>
}

export class UnconfiguredIssueClassifier implements IssueClassifier {
  async suggestCategory(_image: Buffer): Promise<CategorySuggestion[]> {
    throw new Error('Issue classifier is not configured. Configure a validated model before requesting predictions.')
  }
}
