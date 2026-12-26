import { cva } from 'class-variance-authority'

const badgeVariants = cva('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', {
  variants: {
    variant: {
      default: 'bg-primary text-primary-foreground',
      secondary: 'bg-secondary text-secondary-foreground',
      outline: 'border border-border text-muted-foreground',
      accent: 'bg-accent-soft text-accent-text',
    },
  },
  defaultVariants: { variant: 'secondary' },
})

export { badgeVariants }
