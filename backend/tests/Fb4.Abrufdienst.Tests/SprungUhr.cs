namespace Fb4.Abrufdienst.Tests;

/// <summary>
/// Simulierte Zeit: Jedes Warten stellt die Uhr weiter und endet sofort, damit kein
/// Test wirklich wartet. <see cref="Anhalten"/> lässt ein Warten stehen.
/// </summary>
public sealed class SprungUhr(DateTimeOffset start) : TimeProvider
{
    DateTimeOffset jetzt = start;

    public List<TimeSpan> Pausen { get; } = [];
    public Func<TimeSpan, bool> Anhalten { get; set; } = _ => false;

    public override DateTimeOffset GetUtcNow() => jetzt;

    public void Vor(TimeSpan dauer) => jetzt += dauer;

    public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
    {
        lock (Pausen) Pausen.Add(dueTime);
        if (!Anhalten(dueTime))
        {
            jetzt += dueTime;
            ThreadPool.QueueUserWorkItem(_ => callback(state));
        }
        return new Stumm();
    }

    sealed class Stumm : ITimer
    {
        public bool Change(TimeSpan dueTime, TimeSpan period) => true;
        public void Dispose() { }
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
