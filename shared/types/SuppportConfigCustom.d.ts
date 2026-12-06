interface SupportTrackerOption {
  id: number
  name: string
  targetTrackerId?: number
  purpose: string
}

interface SupportProjectOption {
  id: number
  name: string
  purpose: string
}

interface SupportBuildPurposeOption {
  name: string
  purpose: string
}

interface SupportCustomLookupOption {
  name: string
  category: string
  purpose: string
}