import { Button as BaseButton } from '@base-ui/react/button'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { buttonVariants } from './button-variants'

function Button({ className, variant, size, ...props }: React.ComponentProps<typeof BaseButton> & VariantProps<typeof buttonVariants>) {
  return <BaseButton data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
export { Button }
