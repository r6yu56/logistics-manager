/* ECharts 图表封装 */
(function () {
  'use strict';

  if (typeof echarts === 'undefined') {
    window.Charts = { resizeAll() {} };
    return;
  }

  const COLORS = {
    primary: '#2563eb',
    sky: '#0ea5e9',
    green: '#16a34a',
    amber: '#f59e0b',
    red: '#dc2626',
    slate: '#94a3b8',
    grid: '#eef2f7',
    text: '#64748b',
  };

  const STATUS_COLOR = {
    pending: '#94a3b8',
    dispatched: '#2563eb',
    in_transit: '#0ea5e9',
    delivered: '#16a34a',
    exception: '#dc2626',
  };

  const instances = new WeakMap();

  function get(el) {
    if (!el) return null;
    let inst = instances.get(el);
    if (!inst) {
      inst = echarts.init(el, null, { renderer: 'canvas' });
      instances.set(el, inst);
    }
    return inst;
  }

  function monthLabel(m) {
    const parts = String(m).split('-');
    return parts.length === 2 ? `${Number(parts[1])}月` : m;
  }

  const baseTooltip = {
    backgroundColor: 'rgba(15,23,42,0.92)',
    borderWidth: 0,
    padding: [8, 12],
    textStyle: { color: '#fff', fontSize: 12 },
    extraCssText: 'border-radius:8px;box-shadow:0 8px 20px rgba(2,8,23,.25)',
  };

  const Charts = {
    /** 仪表盘趋势：订单量 + 签收量 */
    trend(el, data) {
      const chart = get(el);
      if (!chart) return;
      const months = data.map((d) => monthLabel(d.month));
      chart.setOption(
        {
          color: [COLORS.primary, COLORS.green],
          grid: { left: 10, right: 18, top: 40, bottom: 6, containLabel: true },
          tooltip: { ...baseTooltip, trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: '#cbd5e1' } } },
          legend: {
            top: 4,
            right: 4,
            icon: 'roundRect',
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: COLORS.text, fontSize: 12 },
          },
          xAxis: {
            type: 'category',
            data: months,
            boundaryGap: false,
            axisLine: { lineStyle: { color: COLORS.grid } },
            axisTick: { show: false },
            axisLabel: { color: COLORS.text, fontSize: 12 },
          },
          yAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: COLORS.grid, type: 'dashed' } },
            axisLabel: { color: COLORS.text, fontSize: 12 },
          },
          series: [
            {
              name: '订单量',
              type: 'line',
              smooth: true,
              symbol: 'circle',
              symbolSize: 6,
              data: data.map((d) => d.total),
              lineStyle: { width: 2.5 },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: 'rgba(37,99,235,0.22)' },
                  { offset: 1, color: 'rgba(37,99,235,0.01)' },
                ]),
              },
            },
            {
              name: '已签收',
              type: 'line',
              smooth: true,
              symbol: 'circle',
              symbolSize: 6,
              data: data.map((d) => d.delivered),
              lineStyle: { width: 2.5 },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: 'rgba(22,163,74,0.18)' },
                  { offset: 1, color: 'rgba(22,163,74,0.01)' },
                ]),
              },
            },
          ],
        },
        true
      );
    },

    /** 订单状态环形图 */
    statusPie(el, dist, total) {
      const chart = get(el);
      if (!chart) return;
      const data = (dist || []).map((d) => ({
        name: d.label || d.status,
        value: d.count,
        itemStyle: { color: STATUS_COLOR[d.status] || COLORS.slate },
      }));
      chart.setOption(
        {
          tooltip: { ...baseTooltip, trigger: 'item', formatter: '{b}：{c} 单（{d}%）' },
          legend: {
            orient: 'vertical',
            right: 6,
            top: 'middle',
            icon: 'circle',
            itemWidth: 8,
            itemHeight: 8,
            itemGap: 14,
            textStyle: { color: COLORS.text, fontSize: 12 },
          },
          series: [
            {
              type: 'pie',
              radius: ['58%', '78%'],
              center: ['36%', '50%'],
              avoidLabelOverlap: true,
              itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 4 },
              label: {
                show: true,
                position: 'center',
                formatter: () => `{v|${total || 0}}\n{t|订单总数}`,
                rich: {
                  v: { fontSize: 26, fontWeight: 650, color: '#0f172a', lineHeight: 34 },
                  t: { fontSize: 12, color: '#94a3b8', lineHeight: 18 },
                },
              },
              emphasis: { label: { show: true }, scale: true, scaleSize: 4 },
              labelLine: { show: false },
              data,
            },
          ],
        },
        true
      );
    },

    /** 流向城市横向条形图 */
    cityBar(el, data) {
      const chart = get(el);
      if (!chart) return;
      const rows = (data || []).slice().reverse();
      chart.setOption(
        {
          grid: { left: 6, right: 40, top: 10, bottom: 6, containLabel: true },
          tooltip: { ...baseTooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
          xAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: COLORS.grid, type: 'dashed' } },
            axisLabel: { color: COLORS.text, fontSize: 11 },
          },
          yAxis: {
            type: 'category',
            data: rows.map((d) => d.city),
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { color: '#475569', fontSize: 12 },
          },
          series: [
            {
              type: 'bar',
              barWidth: 14,
              data: rows.map((d) => d.count),
              itemStyle: {
                borderRadius: [0, 6, 6, 0],
                color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                  { offset: 0, color: '#7cb0fb' },
                  { offset: 1, color: '#2563eb' },
                ]),
              },
              label: { show: true, position: 'right', color: '#64748b', fontSize: 11 },
            },
          ],
        },
        true
      );
    },

    /** 报表页：月度单量对比柱状 */
    monthlyBar(el, data) {
      const chart = get(el);
      if (!chart) return;
      chart.setOption(
        {
          color: [COLORS.primary, COLORS.green, COLORS.red],
          grid: { left: 10, right: 14, top: 42, bottom: 6, containLabel: true },
          tooltip: { ...baseTooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
          legend: {
            top: 4,
            right: 4,
            icon: 'roundRect',
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: COLORS.text, fontSize: 12 },
          },
          xAxis: {
            type: 'category',
            data: data.map((d) => monthLabel(d.month)),
            axisLine: { lineStyle: { color: COLORS.grid } },
            axisTick: { show: false },
            axisLabel: { color: COLORS.text, fontSize: 12 },
          },
          yAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: COLORS.grid, type: 'dashed' } },
            axisLabel: { color: COLORS.text, fontSize: 12 },
          },
          series: [
            { name: '订单量', type: 'bar', barWidth: 18, itemStyle: { borderRadius: [5, 5, 0, 0] }, data: data.map((d) => d.total) },
            { name: '已签收', type: 'bar', barWidth: 18, itemStyle: { borderRadius: [5, 5, 0, 0] }, data: data.map((d) => d.delivered) },
            { name: '异常', type: 'bar', barWidth: 18, itemStyle: { borderRadius: [5, 5, 0, 0] }, data: data.map((d) => d.exception) },
          ],
        },
        true
      );
    },

    resizeAll() {
      document.querySelectorAll('.chart').forEach((el) => {
        const inst = instances.get(el);
        if (inst) inst.resize();
      });
    },
  };

  let timer = null;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => Charts.resizeAll(), 150);
  });

  window.Charts = Charts;
})();