# Residue Gate

Quadratic residues · Goldwasser–Micali · Rabin · Blum–Goldwasser · chosen-ciphertext attacks

## What It Is

A browser-only laboratory for the gap between a public Jacobi symbol and private quadratic residuosity. Square actual numbers, encrypt bits, recover the four roots of a square coprime to the Rabin modulus, factor a modulus through a deliberately vulnerable root oracle, and run the Blum–Goldwasser stream. Anyone can advance that stream. The backward-unpredictability statement is distributional: it concerns a freshly sampled start at cryptographic sizes, not every manually selected seed; the lab exposes fixed points and the deliberately tiny orbit’s public cycle. The final Challenge runs student-written Python against fresh 256-bit Blum moduli and measures whether one query to the canonical root oracle turns telling a square from a pseudosquare (both with Jacobi symbol +1) from a coin toss into a sure answer.

Built to the [Crypto Lab master template](https://github.com/systemslibrarian/crypto-lab/blob/main/audits/_MASTER-TEMPLATE.md); the original brief is included. Shared UI and accessibility machinery derives from MIT-licensed Crypto Lab siblings by Paul Clark.

## Exhibits

1. Roots modulo a prime, using the p ≡ 3 mod 4 shortcut or Tonelli–Shanks, with independent square-back checks.
2. A CRT residue grid and a scored square-or-pseudosquare game. Labels remain hidden until revealed.
3. Real randomized Goldwasser–Micali encryption, repeated ciphertexts, and public XOR malleability.
4. All four Rabin roots, canonical selection, redundant encoding, and randomized one-bit Rabin.
5. A root-oracle attack receiving only N and one answer. A recovered factor is independently multiplied back and can decrypt earlier GM ciphertexts under the deliberately shared session modulus.
6. The Blum–Blum–Shub `x² mod N` generator and Blum–Goldwasser encryption: a real state chain, live BBS/HAC indexing comparison, fresh rejection-sampled coins by default, emitted keystream blocks, transmitted final state, and the factor-assisted rewind. The rewind derives two exponents and applies them with two more modular exponentiations, as counted by HAC Note 8.59. State disclosure, seed reuse, ciphertext-bit tampering, rejected non-residue final states and accepted altered-residue final states are each demonstrated from the current run.
7. Challenge: write `def adversary(oracle) -> int:` in Python, use at most one canonical root query, and measure the success rate and signed distinguishing advantage against fresh 256-bit Blum moduli. A downloadable standard-library kit plays the same game.

## Challenge: tell a square from a pseudosquare with one square root

- **What the program receives.** `oracle.public()` returns `{"n": str, "x": str, "modulus_bits": 256}`: n = p · q from two fresh 128-bit Blum primes, and x with Jacobi symbol +1. `oracle.root(str(c))` returns the square root of c that is itself a square (exhibit 5's breakable rule). c must be a square modulo n with 0 < c < n and gcd(c, n) = 1. Each method may be called once; each game has 4 seconds.
- **What it returns.** `0` if x is a square modulo n, `1` if x is a pseudosquare (a fair hidden bit decides which).
- **How a game is won.** The answer equals the hidden bit. The first broken rule stops the run with a message, even if the program catches the error; it is never scored.
- **Predicted results.** The worked attack picks a with Jacobi symbol −1, sends a² and gets a root r that is neither a nor −a, so gcd(r − a, n) is a prime factor; with p and q, Euler's criterion classifies x. It wins every game. The starter (always 0), the same attack with a of Jacobi symbol +1 (no factor, so always 1), and the searches for a factor without the oracle that the tests try (trial division and Pollard's rho) are right about half the time.
- **Python kit.** `residue-gate-python-kit.zip` (from `python/`) runs the same game with `python run_game.py`. It runs the student program in a separate process, so the program sees only `public` and `root`, and uses the page's limits and messages.

## When to Use It

Teach why public Jacobi +1 is insufficient to classify squares, and why one-wayness or correct decryption does not imply chosen-ciphertext security. Not for generating or handling production keys.

## Live Demo

[Residue Gate](https://systemslibrarian.github.io/crypto-lab-residue-gate/). Run the exhibits or write and measure a Python attack in the final Challenge. Publication is gated by unit, native-Python, browser claims, accessibility, and concrete mutation tests.

## What Can Go Wrong

- GM is malleable: multiplying by the public pseudosquare flips a bit.
- A canonical QR root oracle can expose factors through gcd(m − x, N).
- Redundancy **does not universally refuse** random squares. Some roots accidentally match; multiple matches are refused. The default toy query is a verified refusal, not a CCA-security proof.
- Goldwasser–Micali semantic security relies on the quadratic-residuosity assumption for the prescribed key distribution. The classroom modulus provides no confidentiality. HAC Note 8.58(i) gives Blum–Goldwasser semantic security under the hardness of integer factorization. The page keeps those published foundations distinct and does not turn either assumption into an unconditional claim.
- Plain deterministic Rabin, randomized one-bit Rabin, and CCA-secure encryption have distinct guarantees.
- The private factors remain in the session worker until key discard, regeneration or a worker failure. The current Blum–Goldwasser sender transcript lives in a separate main-thread teaching closure; input retirement, panel navigation, key discard, regeneration and worker failure scrub its rendered transcript and drop the panel-held references to the sender coin, state chain and keystream. In-flight actions retain only public ciphertext snapshots, and returned values remain ordinary JavaScript objects until their handler settles. JavaScript and garbage collection do not provide a physical memory-zeroization proof. The attacker module cannot import the factors. The trusted educational root panel deliberately shows information the attack interface does not receive.
- Blum–Goldwasser is probabilistic public-key encryption with **no authentication**. Its ciphertext contains the message masked by a pseudorandom stream and one final generator state. Flipping a ciphertext bit flips exactly that plaintext bit and nothing rejects it, because the scheme has nothing to reject with. HAC Note 8.58(iii) records that it also falls to a chosen-ciphertext attack, as Rabin does.
- Encryption normally samples a fresh uniform unit `r` by rejection and does not transmit it; the manual seed is a labelled reproducibility override. Reusing `r` repeats the keystream prefix. For equal-length messages, as enforced by the executable negative control, it also repeats the transmitted final state and yields `c XOR c′ = m XOR m′` from two actual encryptions.
- Disclosing an internal generator state hands over **its current output block and every subsequent block** to anyone holding N. In the pinned `N = 437, r = 5` fixture, the orbit publicly returns to disclosed `x₂` after 30 forward squarings; the last public state before that return is the unique predecessor `x₁ = 188`, so the earlier wire block is recovered without consulting `x₀`, the seed or the factors. Manual `r = 1` and `r = N−1` enter the public fixed state `x₀ = 1`; the page computes and exposes that degeneracy instead of attaching a backward-security claim to it.
- The original 1984 Blum–Goldwasser presentation requires `p,q ≡ 7 (mod 8)`. HAC Algorithm 8.55 requires distinct primes `p,q ≡ 3 (mod 4)`. This lab generates candidates with 40 Miller–Rabin rounds and accurately calls them probable primes; construction correctness and security assume the accepted candidates really are prime.
- HAC Algorithm 8.56 writes the message as `t` full `h`-bit blocks. Supporting a shorter final block is this lab’s explicit teaching adaptation: it XORs only the needed prefix of the final keystream block and carries the original bit length. This differs from the full-block presentation in HAC. The displayed payload sizes count packed bits at the modulus width for each group element and omit framing. A wire format could use a length prefix to delimit the masked bits, with additional space for byte alignment where needed.
- The implementation refuses a final state outside `QR_N`; that is a ciphertext-validity guard, not sender authentication. A separate control substitutes a different valid quadratic residue and passes the guard; the learner view reports the plaintext actually recovered, and the pinned toy case changes it.
- The three published descriptions of this generator **do not share an indexing convention**, and they differ by one squaring. Experiment 6 runs HAC Algorithm 8.56 and says so on the page; BBS 1986 and Blum–Goldwasser 1984 each emit their first bit one state earlier.
- Bits that look random are not evidence of pseudorandomness, and this lab runs no statistical test that could be mistaken for a proof.
- Experiment 6 is **not** BBS credential signing or any BBS+ signature scheme. The initials collide; the constructions are unrelated.
- JavaScript BigInt is variable-time. No keys are persisted. Key regeneration terminates the old worker and retires old results.

## Real-World Usage

Quadratic residuosity underlies the historical Goldwasser–Micali construction and related proof systems. Rabin illustrates an unusually direct relationship between inversion and factoring, while exposing the separate problem of secure decryption interfaces.

## Further Reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Jacobi-positive classes, Goldwasser–Micali encryption, Challenge.** Shafi Goldwasser and Silvio Micali, “Probabilistic encryption,” Journal of Computer and System Sciences 28(2), 1984, pp. 270–299. [doi:10.1016/0022-0000(84)90070-9](https://doi.org/10.1016/0022-0000(84)90070-9). Jacobi-positive classes: Read the construction and security sections for the public Jacobi-positive classes that the grid keeps visually indistinguishable until the factors are revealed. Goldwasser–Micali encryption: The probabilistic-encryption construction explains why both plaintext classes have public Jacobi symbol positive while decryption with a factor separates them. Challenge: Their encryption scheme rests on the question in this game: is a number with Jacobi symbol +1 a square or a pseudosquare? Without the factors, no fast way to answer it is known.
- **Goldwasser–Micali encryption, BBS and Blum–Goldwasser stream.** Danny Dolev, Cynthia Dwork and Moni Naor, “Non-malleable cryptography,” Proceedings of the 23rd Annual ACM Symposium on Theory of Computing (STOC ’91), 1991, pp. 542–552. [doi:10.1145/103418.103474](https://doi.org/10.1145/103418.103474). Goldwasser–Micali encryption: Defines non-malleability, an extension of semantic security: given a ciphertext, it must be impossible to make a different ciphertext whose plaintext is related, and multiplying a GM ciphertext by the public pseudosquare does exactly that by flipping the hidden bit. BBS and Blum–Goldwasser stream: Flipping a Blum–Goldwasser ciphertext bit flips the same plaintext bit, another related ciphertext of this kind, and nothing in the scheme rejects it.
- **Rabin root-oracle break, Challenge.** Michael O. Rabin, “Digitalized Signatures and Public-key Functions as Intractable as Factorization,” MIT Laboratory for Computer Science Technical Report MIT-LCS-TR-212, 1979. [Official source (no DOI)](https://hdl.handle.net/1721.1/149499). Rabin root-oracle break: The opening reduction connects a nontrivial square-root answer to factoring, which is the exact mechanism measured in the oracle break. Challenge: Rabin shows that anyone who can take square roots modulo n can factor n. Your program uses that idea with a single root.
- **Rabin root-oracle break.** Moni Naor and Moti Yung, “Public-key cryptosystems provably secure against chosen ciphertext attacks,” Proceedings of the 22nd Annual ACM Symposium on Theory of Computing (STOC ’90), 1990, pp. 427–437. [doi:10.1145/100216.100273](https://doi.org/10.1145/100216.100273). Rabin root-oracle break: Builds public-key encryption secure against chosen-ciphertext attacks from a scheme secure against passive eavesdropping plus a non-interactive zero-knowledge proof, with a concrete version based on quadratic residuosity; the oracle break shows why that step is needed, because Rabin inversion is as hard as factoring and yet one chosen-ciphertext query to the root oracle factors the modulus.
- **BBS and Blum–Goldwasser stream.** L. Blum, M. Blum and M. Shub, “A Simple Unpredictable Pseudo-Random Number Generator,” SIAM Journal on Computing 15(2), 1986, pp. 364–383. [doi:10.1137/0215025](https://doi.org/10.1137/0215025). BBS and Blum–Goldwasser stream: Sections on the generator and backward unpredictability define the repeated-squaring state chain and the distributional boundary used by the stream exhibit.
- **BBS and Blum–Goldwasser stream.** Manuel Blum and Shafi Goldwasser, “An Efficient Probabilistic Public-Key Encryption Scheme Which Hides All Partial Information,” Lecture Notes in Computer Science 196, 1985, pp. 289–299. [doi:10.1007/3-540-39568-7_23](https://doi.org/10.1007/3-540-39568-7_23). BBS and Blum–Goldwasser stream: The encoding, encryption and decoding algorithms explain the masked blocks, transmitted final state and factor-assisted rewind.
- **BBS and Blum–Goldwasser stream.** Werner Alexi, Benny Chor, Oded Goldreich and Claus P. Schnorr, “RSA and Rabin Functions: Certain Parts are as Hard as the Whole,” SIAM Journal on Computing 17(2), 1988, pp. 194–209. [doi:10.1137/0217013](https://doi.org/10.1137/0217013). BBS and Blum–Goldwasser stream: Proves that guessing the least-significant bit of x from x² mod N with any non-negligible advantage is as hard as factoring N, and that the log n low bits (n the length of N) are secure together, the scale of the h = ⌊log₂⌊log₂ N⌋⌋ low bits the stream exhibit takes from each squared state.
- **BBS and Blum–Goldwasser stream.** John Kelsey, Bruce Schneier, David Wagner and Chris Hall, “Cryptanalytic Attacks on Pseudorandom Number Generators,” Fast Software Encryption (FSE ’98), Lecture Notes in Computer Science, 1998, pp. 168–188. [doi:10.1007/3-540-69710-1_12](https://doi.org/10.1007/3-540-69710-1_12). BBS and Blum–Goldwasser stream: A study of cryptanalytic attacks on pseudorandom number generators, the kind of failure the stream exhibit's controls show for the x² mod N generator: a disclosed internal state hands over its current block and every later block, and a reused seed repeats the keystream.

<!-- END GENERATED FURTHER READING -->

Additional implementation references retained from the existing lab are Katz–Lindell, third edition §§9.1, 15.4 and 15.5; [HAC Chapter 2](https://cacr.uwaterloo.ca/hac/about/chap2.pdf), [Chapter 3](https://cacr.uwaterloo.ca/hac/about/chap3.pdf), [Chapter 5](https://cacr.uwaterloo.ca/hac/about/chap5.pdf) and [Chapter 8](https://cacr.uwaterloo.ca/hac/about/chap8.pdf). The general-prime root implementation uses Tonelli–Shanks, a standard order-halving algorithm, instead of reproducing the brief's textbook pseudocode verbatim.

## How to Run Locally

Node 22 or newer:

```sh
npm ci
npm run dev
```

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Factor Forge](https://systemslibrarian.github.io/crypto-lab-factor-forge/)
- [Prime Witness](https://systemslibrarian.github.io/crypto-lab-prime-witness/)
- [Hidden Bit](https://systemslibrarian.github.io/crypto-lab-hidden-bit/)
- [Paillier Gate](https://systemslibrarian.github.io/crypto-lab-paillier-gate/)
- [Educational RSA](https://systemslibrarian.github.io/crypto-lab-rsa-educational/)

<!-- END GENERATED RELATED DEMOS -->

Source review used the exact sibling commits pinned in the brief. Existing roots, factoring and residuosity components overlap in primitives; this lab joins the residue classification, encryption, root selection and oracle break into one experiment. It does not claim those primitives were absent from the fleet.

## Build & Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:mutations
```

The suite contains 57 TypeScript unit tests and 23 native-Python kit tests, including fresh 2048-bit key generation, exhaustive toy roots and oracle outcomes, GM round trips, public-only module/source-boundary checks, deterministic testing of the rejection sampler, malformed-ciphertext guards, shared browser/Python Challenge fixtures, and the two published Blum–Goldwasser and BBS worked examples reproduced down to every intermediate. No coverage percentage is claimed. Forty-one production-browser tests rederive roots, gcd factors, generator states, keystream blocks, the seed-reuse relation, public-cycle predecessor, disclosure boundary and BBS/HAC indexing from displayed data; they also exercise the Python runtime, result lifecycle, error recovery, sharing, Further reading, and wide/narrow accessibility states. Forty existing exhibit mutations plus 26 Tier A Challenge-condition mutations must build, change bundle bytes, fail a named previously passing test, restore exactly, and pass again.

Production-build accessibility scans run at 1280 and 320 pixels through real success, reuse, disclosure, ciphertext tampering, non-residue refusal, accepted altered-residue, empty-message evidence and invalid-seed controls. The fleet's contrast and non-text oracles are preserved; no failed rule is disabled. Browser checks run in CI when no supported local browser-control surface is available.

The Actions workflow gates Pages deployment and Dependabot auto-merge on the entire suite, handles PRs and manual dispatch, and dispatches deployment after an automated merge.

## Performance

Prime generation and attacks run off-thread. The 2048-bit modulus is real; the explicitly labelled 437 toy fixture makes every residue and root inspectable. Batch measurements report actual outcomes, not a universal success/refusal probability. Timings belong to the executing browser.

The Crypto Lab catalog integration records this lab’s concept, level, source evidence and fleet automation. Playwright port 4223 is unique across all 223 registered configurations; strictPort is enforced and existing servers are never reused.

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
