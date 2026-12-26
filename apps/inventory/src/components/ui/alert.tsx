import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
const alertVariants = cva('relative flex w-full gap-3 rounded-lg border p-4 text-sm [&_svg]:shrink-0', {
  variants: {
    variant: {
      default: 'bg-card text-foreground',
      destructive: 'bg-destructive-soft text-destructive-text border-transparent',
      success: 'bg-success-soft text-success border-transparent',
    },
  },
  defaultVariants: { variant: 'default' },
})
function Alert({ className, variant, ...props }: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}
function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="alert-title" className={cn('font-medium leading-snug tracking-tight', className)} {...props} />
}
function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="alert-description" className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />
}
export { Alert, AlertTitle, AlertDescription }
