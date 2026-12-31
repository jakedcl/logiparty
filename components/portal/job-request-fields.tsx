type Values = {
  name: string;
  jobStart: string;
  jobEnd: string;
  clientPocName: string;
  clientPocPhone: string;
  notes: string;
};

/** Fields a client fills in for a job request, new or being edited. */
export function JobRequestFields({
  values,
  showNotes = true,
}: {
  values?: Values;
  /** Off once the team has put its own notes on the job. */
  showNotes?: boolean;
}) {
  return (
    <>
      <label className="app-label">
        Job name
        <input
          name="name"
          required
          placeholder="Job name"
          defaultValue={values?.name}
          className="lp-input mt-1"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="app-label">
          Job start
          <input
            type="datetime-local"
            name="jobStart"
            defaultValue={values?.jobStart}
            className="lp-input mt-1"
          />
        </label>
        <label className="app-label">
          Job end
          <input
            type="datetime-local"
            name="jobEnd"
            defaultValue={values?.jobEnd}
            className="lp-input mt-1"
          />
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="app-label">
          On-site contact name
          <input
            name="clientPocName"
            placeholder="Name"
            defaultValue={values?.clientPocName}
            className="lp-input mt-1"
          />
        </label>
        <label className="app-label">
          On-site contact phone
          <input
            name="clientPocPhone"
            type="tel"
            placeholder="Phone"
            defaultValue={values?.clientPocPhone}
            className="lp-input mt-1"
          />
        </label>
      </div>
      {showNotes ? (
        <label className="app-label">
          Details for the team
          <textarea
            name="notes"
            rows={3}
            placeholder="Notes"
            defaultValue={values?.notes}
            className="lp-input mt-1"
          />
        </label>
      ) : null}
    </>
  );
}
