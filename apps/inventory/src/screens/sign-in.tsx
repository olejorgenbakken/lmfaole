// The signed-out screens: missing configuration, checking the session, and
// sign-in by magic link or provider. Authentication itself is Supabase's.
import { useState, type SubmitEvent } from 'react'
import { Loader2, Mail, ShieldCheck } from 'lucide-react'
import { requestSignInLink, signInWithProvider } from '../lib/api'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'

export function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-1 text-base font-semibold tracking-tight">
      <span aria-hidden="true" className="grid size-7 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
        P
      </span>
      <span>
        personal<span className="font-normal text-muted-foreground">inventory</span>
      </span>
    </div>
  )
}

export function CheckingScreen() {
  return (
    <main className="grid min-h-screen place-items-center">
      <span role="status" aria-label="Laster">
        <Loader2 aria-hidden="true" className="size-6 animate-spin text-muted-foreground" />
      </span>
    </main>
  )
}

export function ConfigureScreen() {
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <Card className="w-full max-w-md">
        <CardHeader className="gap-6">
          <Brand />
          <div className="flex flex-col gap-2">
            <CardTitle className="text-2xl">Konfigurer Supabase</CardTitle>
            <CardDescription>Legg Supabase URL og publishable key i .env.local. Ikke bruk secret- eller service-role-nøkkel i frontend.</CardDescription>
          </div>
        </CardHeader>
      </Card>
    </main>
  )
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
      <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.8V6.5H1.4a12 12 0 0 0 0 11l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l2.8-2.8A11.9 11.9 0 0 0 12 0 12 12 0 0 0 1.4 6.5l4 3.1C6.3 6.8 8.9 4.7 12 4.7Z" />
    </svg>
  )
}
function GitHubIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-4">
      <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.2-3.1-.1-.3-.5-1.6.1-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.6.3 2.9.2 3.2.8.8 1.2 1.9 1.2 3.1 0 4.7-2.8 5.7-5.5 6 .4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z" />
    </svg>
  )
}

export function SignInScreen({ error, setError }: { error: string; setError: (message: string) => void }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const redirectTo = window.location.origin + import.meta.env.BASE_URL

  async function signIn(event: SubmitEvent) {
    event.preventDefault()
    setError('')
    const { error: authError } = await requestSignInLink(email, redirectTo)
    if (authError) {
      setError(authError.message)
    } else {
      setSent(true)
    }
  }
  async function provider(name: 'google' | 'github') {
    setError('')
    const { error: authError } = await signInWithProvider(name, redirectTo)
    if (authError) {
      setError(authError.message)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center p-5">
      <Card className="w-full max-w-md">
        <CardHeader className="gap-8">
          <Brand />
          <div className="flex flex-col gap-2">
            <h1 className="text-title font-semibold">Logg inn</h1>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {sent ? (
            <Alert variant="success" role="status">
              <Mail aria-hidden="true" className="size-4" />
              <AlertTitle>Innloggingslenke sendt. Sjekk e-posten din.</AlertTitle>
            </Alert>
          ) : (
            <form
              onSubmit={(event) => {
                void signIn(event)
              }}
              className="flex flex-col gap-3"
            >
              <Label htmlFor="email">E-postadresse</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="deg@eksempel.no"
                autoComplete="email"
              />
              <Button type="submit" className="w-full">
                Send innloggingslenke
              </Button>
            </form>
          )}
          <div className="flex items-center gap-3" aria-hidden="true">
            <Separator className="flex-1" />
            <span className="text-xs text-muted-foreground">eller</span>
            <Separator className="flex-1" />
          </div>
          <div className="flex flex-col gap-2">
            <Button type="button" variant="outline" className="w-full" onClick={() => void provider('google')}>
              <GoogleIcon /> Fortsett med Google
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={() => void provider('github')}>
              <GitHubIcon /> Fortsett med GitHub
            </Button>
          </div>
          {error && (
            <p className="text-sm text-destructive-text" role="alert">
              {error}
            </p>
          )}
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck aria-hidden="true" className="size-3.5" /> Autentisering via Supabase
          </p>
        </CardContent>
      </Card>
    </main>
  )
}
