/**
 * Password checks, run in the browser before an account or a new password is submitted.
 * A bundled list of the most commonly used and most leaked passwords, plus a few patterns that are as bad
 * (a repeated character, a keyboard or number run, the person's own email or name). Not a substitute for the
 * service's own rules: it only stops the obvious ones early, with a plain explanation.
 */
export const MIN_PASSWORD = 8

const COMMON = `password passw0rd p@ssw0rd p@ssword password1 password12 password123 password1234 password! pass1234 passpass 1234 12345 123456 1234567 12345678 123456789 1234567890 0123456789 987654321 87654321 11111111 00000000 12341234 12121212 11223344 1q2w3e4r 1q2w3e4r5t 1qaz2wsx 1qazxsw2 qazwsxedc zaq12wsx qwerty qwerty1 qwerty12 qwerty123 qwertyui qwertyuiop qwerty12345 asdfgh asdfghjk asdfghjkl zxcvbnm zxcvbnm1 abc123 abc12345 abcd1234 abcdefgh abcdefg1 abcd123 letmein letmein1 letmein123 welcome welcome1 welcome123 admin admin123 administrator root toor login master hello hello123 hello1234 helloworld monkey monkey123 dragon dragon123 football football1 baseball baseball1 basketball soccer hockey batman superman spiderman starwars pokemon naruto iloveyou iloveyou1 ilovegod ilovelilac lilac lilac123 lilaclilac sunshine sunshine1 princess princess1 shadow shadow1 michael jennifer jessica ashley daniel thomas andrew joshua matthew charlie charlie1 jordan jordan23 hunter hunter2 trustno1 trustnoone secret secret123 whatever freedom flower flower1 cookie cookies chocolate summer winter spring autumn monday friday internet computer samsung google google123 facebook twitter youtube amazon apple apple123 iphone microsoft windows linux ubuntu test test123 test1234 testing testing123 guest guest123 user user123 default changeme changeme123 temp temp123 mypassword mypassword1 mypass mypass123 passwort motdepasse contrasena contraseña senha123 qazwsx qweasd qweasdzxc qwe123 qwe12345 1qazZAQ! zaq1zaq1 pass word pass123 pass1 access access14 mustang mustang1 ranger ferrari cheese banana mickey mickey1 jesus jesus1 bailey buster tigger tiger harley matrix maggie ginger killer pepper hannah thunder phoenix cowboy silver golden diamond purple orange yellow rainbow butterfly beautiful love love123 lovely loveyou angel angel123 forever newyork 696969 666666 555555 123123 123123123 112233 121212 654321 7777777 159753 147258369 741852963 a1b2c3d4 aa123456 a123456 a123456789 1111111111 zxcvbn asdf1234 asdfasdf qwertyqwerty iloveu lovelove nothing blahblah trustme`.split(/\s+/)
const WEAK = new Set(COMMON.map((w) => w.toLowerCase()))

const RUNS = ['0123456789', '9876543210', 'abcdefghijklmnopqrstuvwxyz', 'zyxwvutsrqponmlkjihgfedcba', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'poiuytrewq', 'lkjhgfdsa', 'mnbvcxz']

/** A leetspeak-flattened, lower-case copy: "P@ssw0rd!" and "password" are the same password. */
function plain(p: string): string {
  return p
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[10!|]/g, (c) => (c === '0' ? 'o' : 'i'))
    .replace(/[$5]/g, 's')
    .replace(/\+/g, 't')
}

/** What is wrong with this password, in a sentence for the person, or null when it is acceptable. */
export function passwordProblem(password: string, who: { email?: string; name?: string } = {}): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  const low = password.toLowerCase()
  const bare = low.replace(/[^a-z0-9]+$/g, '').replace(/\d+$/g, '') // ("password2024!" is "password")
  if (WEAK.has(low) || WEAK.has(plain(password)) || WEAK.has(bare) || WEAK.has(plain(bare))) return 'That password is one of the most common ones (and has appeared in leaks). Choose something less guessable.'
  if (new Set(low).size <= 2) return 'Use a mix of different characters, not one repeated.'
  for (const run of RUNS) {
    for (let i = 0; i + 6 <= run.length; i++) if (low.includes(run.slice(i, i + 6)) && low.replace(/[^a-z0-9]/g, '').length <= run.slice(i, i + 6).length + 3) return 'Avoid keyboard and number runs like “12345678” or “qwerty”.'
  }
  const local = (who.email ?? '').split('@')[0].toLowerCase()
  if (local.length >= 4 && low.includes(local)) return 'Don’t use your email address in your password.'
  const first = (who.name ?? '').trim().toLowerCase()
  if (first.length >= 4 && low === first) return 'Don’t use your name as your password.'
  return null
}
