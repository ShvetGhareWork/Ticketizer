'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Eye, RotateCcw } from 'lucide-react';
import {
  HallLayout,
  HallSeatConfig,
  SeatAvailabilityStatus,
  SeatCategory,
} from '@/types/theatre';

interface TheatreHall3DProps {
  layout: HallLayout;
  seatStatusMap: Record<string, SeatAvailabilityStatus>;
  selectedSeatIds: string[];
  priceByCategory: Record<SeatCategory, number>;
  onToggleSeat: (seatId: string) => void;
  previewSeatId?: string | null;
  onChangePreviewSeat?: (seatId: string | null) => void;
}

const COLOR_SELECTED = new THREE.Color('#0d6efd');
const COLOR_HOVERED = new THREE.Color('#38bdf8');
const COLOR_BOOKED = new THREE.Color('#334155');
const COLOR_HELD = new THREE.Color('#f59e0b');
const COLOR_CATEGORY: Record<SeatCategory, THREE.Color> = {
  STANDARD: new THREE.Color('#881337'),
  PREMIUM: new THREE.Color('#9f1239'),
  VIP: new THREE.Color('#b45309'),
};

function CameraRig({
  previewSeat,
  rowMap,
  screenPos,
  hallDepth,
  maxStepHeight,
}: {
  previewSeat: HallSeatConfig | null;
  rowMap: Map<string, { stepHeight: number; distanceFromScreen: number }>;
  screenPos: [number, number, number];
  hallDepth: number;
  maxStepHeight: number;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl } = useThree();
  const overviewY = maxStepHeight + 6.8;
  const overviewZ = hallDepth + 8.5;
  const desiredPos = useRef(new THREE.Vector3(0, overviewY, overviewZ));
  const desiredTarget = useRef(new THREE.Vector3(0, 1.4, hallDepth * 0.45));
  const isTransitioning = useRef(false);

  const baseEuler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const targetOffset = useRef({ yaw: 0, pitch: 0 });
  const currentOffset = useRef({ yaw: 0, pitch: 0 });
  const dragState = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    if (previewSeat) {
      const rowMeta = rowMap.get(previewSeat.row);
      if (rowMeta) {
        const eyeY = rowMeta.stepHeight + 1.15;
        const eyeZ = rowMeta.distanceFromScreen;
        desiredPos.current.set(previewSeat.x, eyeY, eyeZ);

        const dummyCam = new THREE.PerspectiveCamera();
        dummyCam.position.set(previewSeat.x, eyeY, eyeZ);
        dummyCam.lookAt(screenPos[0], screenPos[1], screenPos[2]);
        baseEuler.current.setFromQuaternion(dummyCam.quaternion, 'YXZ');

        targetOffset.current = { yaw: 0, pitch: 0 };
        currentOffset.current = { yaw: 0, pitch: 0 };
        isTransitioning.current = true;
      }
    } else {
      desiredPos.current.set(0, overviewY, overviewZ);
      desiredTarget.current.set(0, 1.4, hallDepth * 0.45);
      isTransitioning.current = true;
    }
  }, [previewSeat, rowMap, screenPos, hallDepth, overviewY, overviewZ]);

  useEffect(() => {
    if (!previewSeat) return;
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      dragState.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      dom.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.current.active) return;
      const dx = e.clientX - dragState.current.lastX;
      const dy = e.clientY - dragState.current.lastY;
      dragState.current.lastX = e.clientX;
      dragState.current.lastY = e.clientY;

      const sensitivity = 0.0045;
      targetOffset.current.yaw = THREE.MathUtils.clamp(
        targetOffset.current.yaw + dx * sensitivity,
        -0.7,
        0.7
      );
      targetOffset.current.pitch = THREE.MathUtils.clamp(
        targetOffset.current.pitch + dy * sensitivity,
        -0.32,
        0.35
      );
    };

    const onPointerUp = () => {
      dragState.current.active = false;
      dom.style.cursor = 'grab';
    };

    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      dom.style.cursor = 'auto';
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [previewSeat, gl]);

  useFrame((_, delta) => {
    const t = 1 - Math.exp(-delta * 7.5);

    if (previewSeat) {
      camera.position.lerp(desiredPos.current, t);

      currentOffset.current.yaw = THREE.MathUtils.lerp(
        currentOffset.current.yaw,
        targetOffset.current.yaw,
        t * 1.4
      );
      currentOffset.current.pitch = THREE.MathUtils.lerp(
        currentOffset.current.pitch,
        targetOffset.current.pitch,
        t * 1.4
      );

      camera.rotation.order = 'YXZ';
      camera.rotation.y = baseEuler.current.y + currentOffset.current.yaw;
      camera.rotation.x = baseEuler.current.x + currentOffset.current.pitch;
      camera.rotation.z = 0;
      return;
    }

    const controls = controlsRef.current;
    if (!controls) return;

    if (isTransitioning.current) {
      camera.position.lerp(desiredPos.current, t);
      controls.target.lerp(desiredTarget.current, t);
      controls.update();

      if (
        camera.position.distanceTo(desiredPos.current) < 0.04 &&
        controls.target.distanceTo(desiredTarget.current) < 0.04
      ) {
        camera.position.copy(desiredPos.current);
        controls.target.copy(desiredTarget.current);
        controls.update();
        isTransitioning.current = false;
      }
    }
  });

  if (previewSeat) {
    return null;
  }

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={Math.max(32, hallDepth + 16)}
      maxPolarAngle={Math.PI / 2 - 0.06}
      minPolarAngle={0.18}
    />
  );
}

function HallScene({
  layout,
  seatStatusMap,
  selectedSeatIds,
  onToggleSeat,
  onHoverSeat,
  hoveredSeatId,
  previewSeat,
}: Omit<TheatreHall3DProps, 'priceByCategory' | 'previewSeatId' | 'onChangePreviewSeat'> & {
  hoveredSeatId: string | null;
  onHoverSeat: (seatId: string | null) => void;
  previewSeat: HallSeatConfig | null;
}) {
  const cushionRef = useRef<THREE.InstancedMesh>(null);
  const backrestRef = useRef<THREE.InstancedMesh>(null);
  const headrestRef = useRef<THREE.InstancedMesh>(null);
  const armrestRef = useRef<THREE.InstancedMesh>(null);
  const pedestalRef = useRef<THREE.InstancedMesh>(null);

  const stepRef = useRef<THREE.InstancedMesh>(null);
  const stepTrimRef = useRef<THREE.InstancedMesh>(null);
  const wallRibRef = useRef<THREE.InstancedMesh>(null);
  const wallLightRef = useRef<THREE.InstancedMesh>(null);

  const headRef = useRef<THREE.InstancedMesh>(null);
  const shoulderRef = useRef<THREE.InstancedMesh>(null);

  const rowMap = useMemo(() => {
    const map = new Map<string, { stepHeight: number; distanceFromScreen: number }>();
    for (const r of layout.rows) {
      map.set(r.row, { stepHeight: r.stepHeight, distanceFromScreen: r.distanceFromScreen });
    }
    return map;
  }, [layout.rows]);

  const hallDepth = useMemo(() => {
    if (!layout.rows.length) return 15;
    return Math.max(...layout.rows.map((r) => r.distanceFromScreen));
  }, [layout.rows]);

  const hallWidth = useMemo(() => {
    if (!layout.seats.length) return 16;
    const xs = layout.seats.map((s) => s.x);
    return Math.max(15, Math.max(...xs) - Math.min(...xs) + 4.0);
  }, [layout.seats]);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  // Tiered steps + warm LED step trims
  useEffect(() => {
    const mesh = stepRef.current;
    const trim = stepTrimRef.current;
    if (!mesh || !trim) return;
    const dummy = new THREE.Object3D();

    layout.rows.forEach((row, idx) => {
      const riserHeight = row.stepHeight + 0.35;
      dummy.position.set(0, row.stepHeight - riserHeight / 2, row.distanceFromScreen);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(hallWidth, riserHeight, 1.16);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      // Subtle warm-amber recessed step light strip
      dummy.position.set(0, row.stepHeight + 0.008, row.distanceFromScreen - 0.56);
      dummy.scale.set(hallWidth - 0.6, 0.018, 0.035);
      dummy.updateMatrix();
      trim.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    trim.instanceMatrix.needsUpdate = true;
  }, [layout.rows, hallWidth]);

  // Architectural acoustic side-wall ribs & cove light strips
  const ribCountPerSide = 8;
  useEffect(() => {
    const ribs = wallRibRef.current;
    const lights = wallLightRef.current;
    if (!ribs || !lights) return;
    const dummy = new THREE.Object3D();

    const startZ = 2.0;
    const endZ = hallDepth + 1.2;
    const spacing = (endZ - startZ) / (ribCountPerSide - 1);
    const halfW = hallWidth / 2;

    let idx = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < ribCountPerSide; i++) {
        const z = startZ + i * spacing;
        dummy.position.set(side * (halfW - 0.14), 4.0, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.22, 8.2, 0.42);
        dummy.updateMatrix();
        ribs.setMatrixAt(idx, dummy.matrix);

        // Warm cove accent strip beside each acoustic rib
        dummy.position.set(side * (halfW - 0.04), 4.0, z + 0.25);
        dummy.scale.set(0.03, 7.2, 0.04);
        dummy.updateMatrix();
        lights.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    ribs.instanceMatrix.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
  }, [hallDepth, hallWidth]);

  // Luxury multi-part instanced seats (pedestal, cushion, backrest, headrest, armrests)
  useEffect(() => {
    const cushions = cushionRef.current;
    const backrests = backrestRef.current;
    const headrests = headrestRef.current;
    const armrests = armrestRef.current;
    const pedestals = pedestalRef.current;
    if (!cushions || !backrests || !headrests || !armrests || !pedestals) return;

    const dummy = new THREE.Object3D();

    layout.seats.forEach((seat, idx) => {
      const rowMeta = rowMap.get(seat.row);
      if (!rowMeta) return;

      // Pedestal base
      dummy.position.set(seat.x, rowMeta.stepHeight + 0.1, rowMeta.distanceFromScreen);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pedestals.setMatrixAt(idx, dummy.matrix);

      // Plush seat cushion
      dummy.position.set(seat.x, rowMeta.stepHeight + 0.25, rowMeta.distanceFromScreen);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      cushions.setMatrixAt(idx, dummy.matrix);

      // Ergonomic reclined backrest
      dummy.position.set(seat.x, rowMeta.stepHeight + 0.56, rowMeta.distanceFromScreen + 0.21);
      dummy.rotation.set(0.14, 0, 0);
      dummy.updateMatrix();
      backrests.setMatrixAt(idx, dummy.matrix);

      // Sculpted headrest bolster
      dummy.position.set(seat.x, rowMeta.stepHeight + 0.86, rowMeta.distanceFromScreen + 0.25);
      dummy.rotation.set(0.1, 0, 0);
      dummy.updateMatrix();
      headrests.setMatrixAt(idx, dummy.matrix);

      // Sleek armrests
      dummy.position.set(seat.x, rowMeta.stepHeight + 0.36, rowMeta.distanceFromScreen + 0.02);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      armrests.setMatrixAt(idx, dummy.matrix);
    });

    pedestals.instanceMatrix.needsUpdate = true;
    cushions.instanceMatrix.needsUpdate = true;
    backrests.instanceMatrix.needsUpdate = true;
    headrests.instanceMatrix.needsUpdate = true;
    armrests.instanceMatrix.needsUpdate = true;
  }, [layout.seats, rowMap]);

  // Update per-instance seat colors
  useEffect(() => {
    const cushions = cushionRef.current;
    const backrests = backrestRef.current;
    const headrests = headrestRef.current;
    if (!cushions || !backrests || !headrests) return;

    layout.seats.forEach((seat, idx) => {
      const status = seatStatusMap[seat.id] ?? 'available';
      const isSelected = selectedSet.has(seat.id);
      const isHovered = hoveredSeatId === seat.id;

      let color = COLOR_CATEGORY[seat.category];
      if (status === 'booked') {
        color = COLOR_BOOKED;
      } else if (status === 'held') {
        color = COLOR_HELD;
      } else if (isSelected) {
        color = COLOR_SELECTED;
      } else if (isHovered) {
        color = COLOR_HOVERED;
      }

      cushions.setColorAt(idx, color);
      backrests.setColorAt(idx, color);
      headrests.setColorAt(idx, color);
    });

    if (cushions.instanceColor) cushions.instanceColor.needsUpdate = true;
    if (backrests.instanceColor) backrests.instanceColor.needsUpdate = true;
    if (headrests.instanceColor) headrests.instanceColor.needsUpdate = true;
  }, [layout.seats, seatStatusMap, selectedSet, hoveredSeatId]);

  // Seated heads in front of the previewed seat
  const seatedOccupants = useMemo(() => {
    if (!previewSeat) return [];
    const previewRow = rowMap.get(previewSeat.row);
    if (!previewRow) return [];

    return layout.seats.filter((seat, idx) => {
      const r = rowMap.get(seat.row);
      if (!r || r.distanceFromScreen >= previewRow.distanceFromScreen) return false;
      const status = seatStatusMap[seat.id] ?? 'available';
      return status === 'booked' || status === 'held' || idx % 3 === 0;
    });
  }, [previewSeat, layout.seats, rowMap, seatStatusMap]);

  useEffect(() => {
    const heads = headRef.current;
    const shoulders = shoulderRef.current;
    if (!heads || !shoulders) return;

    const dummy = new THREE.Object3D();
    seatedOccupants.forEach((seat, idx) => {
      const r = rowMap.get(seat.row);
      if (!r) return;

      dummy.position.set(seat.x, r.stepHeight + 1.09, r.distanceFromScreen + 0.04);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      heads.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(seat.x, r.stepHeight + 0.85, r.distanceFromScreen + 0.06);
      dummy.updateMatrix();
      shoulders.setMatrixAt(idx, dummy.matrix);
    });

    heads.count = seatedOccupants.length;
    shoulders.count = seatedOccupants.length;
    heads.instanceMatrix.needsUpdate = true;
    shoulders.instanceMatrix.needsUpdate = true;
  }, [seatedOccupants, rowMap]);

  const handleSeatClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (previewSeat || e.instanceId === undefined) return;
    const seat = layout.seats[e.instanceId];
    if (!seat) return;
    const status = seatStatusMap[seat.id] ?? 'available';
    if (status === 'available' || selectedSet.has(seat.id)) {
      onToggleSeat(seat.id);
    }
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (previewSeat || e.instanceId === undefined) return;
    const seat = layout.seats[e.instanceId];
    if (seat) {
      onHoverSeat(seat.id);
      document.body.style.cursor =
        (seatStatusMap[seat.id] ?? 'available') === 'available' || selectedSet.has(seat.id)
          ? 'pointer'
          : 'not-allowed';
    }
  };

  const handlePointerOut = () => {
    onHoverSeat(null);
    document.body.style.cursor = 'auto';
  };

  const [sx, sy, sz] = layout.screen.position;
  const maxStepHeight = layout.rows.length
    ? Math.max(...layout.rows.map((r) => r.stepHeight))
    : 2.5;

  return (
    <>
      <color attach="background" args={['#eef2f6']} />
      <fog attach="fog" args={['#eef2f6', 28, 56]} />

      {/* Studio Architectural Lighting */}
      <hemisphereLight args={['#fff7ed', '#334155', 0.9]} />
      <directionalLight position={[10, 18, 14]} intensity={1.15} color="#fffbeb" />
      <directionalLight position={[-10, 12, 4]} intensity={0.45} color="#e0f2fe" />
      <pointLight position={[sx, sy, sz + 3.0]} intensity={1.4} distance={24} color="#f0f9ff" />

      {/* Proscenium Screen, Champagne Gold Trim & Pleated Side Curtains */}
      <group position={[sx, sy, sz]}>
        {/* Outer Satin Obsidian Frame */}
        <mesh position={[0, 0, -0.1]}>
          <boxGeometry args={[layout.screen.width + 0.9, layout.screen.height + 0.9, 0.16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.25} />
        </mesh>
        {/* Subtle Champagne Gold Trim */}
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[layout.screen.width + 0.14, layout.screen.height + 0.14, 0.04]} />
          <meshStandardMaterial color="#d97706" roughness={0.35} metalness={0.65} />
        </mesh>
        {/* Cinema Screen Surface */}
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[layout.screen.width, layout.screen.height]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#e0f2fe"
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>
        {/* Left & Right Pleated Stage Curtains */}
        <mesh position={[-(layout.screen.width / 2 + 1.1), -0.3, 0.12]}>
          <boxGeometry args={[1.6, layout.screen.height + 1.4, 0.25]} />
          <meshStandardMaterial color="#18181b" roughness={0.92} />
        </mesh>
        <mesh position={[layout.screen.width / 2 + 1.1, -0.3, 0.12]}>
          <boxGeometry args={[1.6, layout.screen.height + 1.4, 0.25]} />
          <meshStandardMaterial color="#18181b" roughness={0.92} />
        </mesh>
      </group>

      {/* Coffered Overhead Ceiling Beams (visible in Seat View so high orbit is unobstructed) */}
      {Boolean(previewSeat) &&
        [3.5, 7.5, 11.5, 15.5].map((zPos) => (
          <mesh key={zPos} position={[0, maxStepHeight + 5.6, zPos]}>
            <boxGeometry args={[hallWidth + 0.4, 0.35, 0.55]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
          </mesh>
        ))}

      {/* Multi-Tiered Stage Apron */}
      <mesh position={[0, 0.08, 1.3]}>
        <boxGeometry args={[hallWidth, 0.24, 3.0]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.21, 0.55]}>
        <boxGeometry args={[layout.screen.width + 1.6, 0.06, 1.1]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.6} metalness={0.15} />
      </mesh>

      {/* Main Hall Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.3, hallDepth / 2 + 2]}>
        <planeGeometry args={[hallWidth + 10, hallDepth + 14]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.9} />
      </mesh>

      {/* Architectural Side Walls & Back Wall */}
      <mesh position={[-hallWidth / 2 - 0.15, 3.9, hallDepth / 2 + 1]}>
        <boxGeometry args={[0.3, 8.6, hallDepth + 6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
      </mesh>
      <mesh position={[hallWidth / 2 + 0.15, 3.9, hallDepth / 2 + 1]}>
        <boxGeometry args={[0.3, 8.6, hallDepth + 6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
      </mesh>
      <mesh position={[0, maxStepHeight + 2.4, hallDepth + 2.2]} visible={Boolean(previewSeat)}>
        <boxGeometry args={[hallWidth + 0.6, 6.0, 0.3]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
      </mesh>

      {/* Instanced Acoustic Side-Wall Ribs & Warm Cove Strips */}
      <instancedMesh ref={wallRibRef} args={[undefined, undefined, ribCountPerSide * 2]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.65} metalness={0.1} />
      </instancedMesh>
      <instancedMesh ref={wallLightRef} args={[undefined, undefined, ribCountPerSide * 2]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.65} />
      </instancedMesh>

      {/* Instanced Tiered Steps & Warm Step Guide Strips */}
      <instancedMesh ref={stepRef} args={[undefined, undefined, layout.rows.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={stepTrimRef} args={[undefined, undefined, layout.rows.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.45} />
      </instancedMesh>

      {/* Instanced Luxury Seat Parts */}
      <instancedMesh ref={pedestalRef} args={[undefined, undefined, layout.seats.length]}>
        <cylinderGeometry args={[0.08, 0.14, 0.2, 10]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
      </instancedMesh>
      <instancedMesh ref={armrestRef} args={[undefined, undefined, layout.seats.length]}>
        <boxGeometry args={[0.64, 0.08, 0.44]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={cushionRef}
        args={[undefined, undefined, layout.seats.length]}
        onClick={handleSeatClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <boxGeometry args={[0.52, 0.15, 0.48]} />
        <meshStandardMaterial roughness={0.45} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={backrestRef}
        args={[undefined, undefined, layout.seats.length]}
        onClick={handleSeatClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <boxGeometry args={[0.52, 0.52, 0.11]} />
        <meshStandardMaterial roughness={0.45} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={headrestRef}
        args={[undefined, undefined, layout.seats.length]}
        onClick={handleSeatClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <boxGeometry args={[0.42, 0.16, 0.13]} />
        <meshStandardMaterial roughness={0.38} metalness={0.1} />
      </instancedMesh>

      {/* Instanced Seated Heads & Shoulders (visible in Preview View) */}
      <instancedMesh
        ref={headRef}
        args={[undefined, undefined, Math.max(1, layout.seats.length)]}
        visible={Boolean(previewSeat)}
      >
        <sphereGeometry args={[0.115, 14, 12]} />
        <meshStandardMaterial color="#334155" roughness={0.75} />
      </instancedMesh>
      <instancedMesh
        ref={shoulderRef}
        args={[undefined, undefined, Math.max(1, layout.seats.length)]}
        visible={Boolean(previewSeat)}
      >
        <boxGeometry args={[0.38, 0.24, 0.18]} />
        <meshStandardMaterial color="#475569" roughness={0.8} />
      </instancedMesh>

      <CameraRig
        previewSeat={previewSeat}
        rowMap={rowMap}
        screenPos={layout.screen.position}
        hallDepth={hallDepth}
        maxStepHeight={maxStepHeight}
      />
    </>
  );
}

export default function TheatreHall3D({
  layout,
  seatStatusMap,
  selectedSeatIds,
  priceByCategory,
  onToggleSeat,
  previewSeatId = null,
  onChangePreviewSeat,
}: TheatreHall3DProps) {
  const [hoveredSeatId, setHoveredSeatId] = useState<string | null>(null);

  const hoveredSeat = useMemo(
    () => layout.seats.find((s) => s.id === hoveredSeatId) ?? null,
    [layout.seats, hoveredSeatId]
  );

  const previewSeat = useMemo(
    () => (previewSeatId ? layout.seats.find((s) => s.id === previewSeatId) ?? null : null),
    [layout.seats, previewSeatId]
  );

  const defaultPreviewTarget = selectedSeatIds[0] ?? null;

  return (
    <div className="relative border border-gray-200 bg-[#eef2f6] h-[360px] sm:h-[480px] lg:h-[540px] w-full overflow-hidden rounded-xl shadow-inner touch-none">
      {/* Top HUD & Preview Controls (non-overlapping on mobile & desktop) */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-10 p-2.5 sm:p-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5 max-w-[65%] sm:max-w-none">
          <div className="px-2.5 py-1 bg-white/90 backdrop-blur border border-gray-200 rounded-lg text-[9px] sm:text-[10px] font-bold text-gray-700 uppercase tracking-wider shadow-sm">
            {previewSeat ? (
              <>
                <span className="sm:hidden">Seat {previewSeat.id} · Drag to Look</span>
                <span className="hidden sm:inline">
                  Seat {previewSeat.id} View (1.15m Eye Height) · Drag to Look Around
                </span>
              </>
            ) : (
              <>
                <span className="sm:hidden">3D Hall · Drag / Tap Seat</span>
                <span className="hidden sm:inline">
                  3D Hall · Drag to Orbit · Click Seat to Select
                </span>
              </>
            )}
          </div>
          {hoveredSeat && !previewSeat && (
            <div className="px-2.5 py-1 bg-white/95 border border-blue-300 rounded-lg text-[10px] sm:text-[11px] font-bold text-blue-900 shadow-sm">
              Seat {hoveredSeat.id} · {hoveredSeat.category} · ${priceByCategory[hoveredSeat.category]} ·{' '}
              {(seatStatusMap[hoveredSeat.id] ?? 'available').toUpperCase()}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {previewSeat ? (
            <button
              type="button"
              onClick={() => onChangePreviewSeat?.(null)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white hover:bg-gray-50 text-gray-900 border border-gray-300 rounded-lg text-[11px] sm:text-xs font-bold shadow-sm transition-all duration-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
              <span>Exit View</span>
            </button>
          ) : defaultPreviewTarget ? (
            <button
              type="button"
              onClick={() => onChangePreviewSeat?.(defaultPreviewTarget)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#0D6EFD] hover:bg-blue-700 text-white rounded-lg text-[11px] sm:text-xs font-bold shadow-sm transition-all duration-200 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview ({defaultPreviewTarget})</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Bottom Legend (responsive for mobile & desktop) */}
      <div className="pointer-events-none absolute bottom-2.5 sm:bottom-3 inset-x-2.5 sm:inset-x-auto sm:right-3 z-10 flex flex-wrap items-center justify-center sm:justify-end gap-2 sm:gap-3 px-2.5 sm:px-3 py-1.5 bg-white/90 backdrop-blur border border-gray-200 rounded-lg text-[9px] sm:text-[10px] font-bold text-gray-600 shadow-sm">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-[#881337] inline-block rounded-xs" /> Standard
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-[#b45309] inline-block rounded-xs" /> VIP
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-[#0d6efd] inline-block rounded-xs" /> Selected
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-[#f59e0b] inline-block rounded-xs" /> Held
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-[#334155] inline-block rounded-xs" /> Booked
        </span>
      </div>

      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 9.8, 25], fov: 54, near: 0.1, far: 120 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <HallScene
          layout={layout}
          seatStatusMap={seatStatusMap}
          selectedSeatIds={selectedSeatIds}
          onToggleSeat={onToggleSeat}
          hoveredSeatId={hoveredSeatId}
          onHoverSeat={setHoveredSeatId}
          previewSeat={previewSeat}
        />
      </Canvas>
    </div>
  );
}
