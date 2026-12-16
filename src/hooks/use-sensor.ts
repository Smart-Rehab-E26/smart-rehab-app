import { useEffect, useState } from 'react';

import { MockSensorSource } from '@/sensors/mock-sensor-source';
import { DataRecord, SensorSource } from '@/sensors/types';

const source: SensorSource = new MockSensorSource();

/** Latest record from the brace while `active` is true. */
export function useSensor(active: boolean) {
  const [record, setRecord] = useState<DataRecord | null>(null);

  useEffect(() => {
    if (!active) return;
    const unsubscribe = source.subscribe((records) => setRecord(records[records.length - 1]));
    source.start();
    return () => {
      unsubscribe();
      source.stop();
    };
  }, [active]);

  return record;
}
