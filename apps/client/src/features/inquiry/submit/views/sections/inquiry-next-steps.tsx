const NEXT_STEPS = [
  { title: "PMCM reviews your inquiry", text: "A coordinator reads the brief and checks the date." },
  { title: "You get your client account", text: "If PMCM takes the event on, you get a link to set a password and sign the conforme." },
  { title: "Planning opens", text: "Proposal, payments and your floorplan preferences live in your client portal." },
] as const;

/** What happens once the inquiry is sent, in three short columns under the form. */
export function InquiryNextSteps() {
  return (
    <section aria-labelledby="inquiry-next-title">
      <h2 id="inquiry-next-title" className="sr-only">What happens after you send it</h2>
      <ol className="grid gap-3.5 md:grid-cols-3 md:gap-6">
        {NEXT_STEPS.map((step) => (
          <li key={step.title} className="border-t border-border-strong pt-3.5">
            <p className="font-serif text-2xl leading-tight text-foreground">{step.title}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
