import { SuperOverGame } from '@/components/arcade/super-over-game';

export default function PlayPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
          Interactive Cricket Arcade
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
          SUPER OVER CHALLENGE.
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#A3A3A3]">
          Time your swing against yorkers, bouncers, and off-spin in 6 electric balls. Use{' '}
          <strong className="text-white">Space</strong> to bowl &amp; swing, or press{' '}
          <strong className="text-white">1 / 2 / 3</strong> to pick Push, Drive, or Loft.
        </p>
      </div>
      <SuperOverGame />
    </div>
  );
}
