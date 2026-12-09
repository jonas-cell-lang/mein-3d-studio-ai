(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOComponentInstances = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;
  const COMPONENT_FIELDS = ['componentDefinitionId', 'componentInstanceId', 'componentMemberIndex'];

  function makeId(prefix) {
    const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
    return prefix + '-' + random;
  }

  function assertMeshObjects(objects) {
    if (!Array.isArray(objects) || objects.length < 1 || objects.length > 100 ||
        objects.some(object => !object || !object.geometry || !object.material || !object.position ||
          !object.rotation || !object.scale || !object.userData || typeof object.userData !== 'object')) {
      throw new Error('Komponenten benötigen 1 bis 100 vollständige Mesh-Objekte.');
    }
  }

  function createDefinition(objects, options = {}) {
    assertMeshObjects(objects);
    if (new Set(objects).size !== objects.length) throw new Error('Komponentenmitglieder müssen eindeutig sein.');
    if (objects.some(object => object.userData.locked === true)) {
      throw new Error('Gesperrte Objekte können nicht zu einer Komponente werden.');
    }
    if (objects.some(object => COMPONENT_FIELDS.some(key => object.userData[key] != null))) {
      throw new Error('Mindestens ein Objekt gehört bereits zu einer Komponente.');
    }
    const definitionId = options.definitionId || makeId('cmp');
    const instanceId = options.instanceId || makeId('ins');
    if (!ID_PATTERN.test(definitionId) || !ID_PATTERN.test(instanceId)) {
      throw new Error('Ungültige Komponentenkennung.');
    }
    const name = String(options.name || objects[0].userData.label || 'Komponente').trim().slice(0, 80) || 'Komponente';
    const groupId = objects.length > 1
      ? (objects.every(object => object.userData.groupId === objects[0].userData.groupId) && objects[0].userData.groupId
        ? objects[0].userData.groupId : makeId('grp'))
      : null;
    objects.forEach((object, index) => {
      object.userData.componentDefinitionId = definitionId;
      object.userData.componentInstanceId = instanceId;
      object.userData.componentMemberIndex = index;
      object.userData.componentMemberCount = objects.length;
      object.userData.componentName = name;
      if (groupId) object.userData.groupId = groupId;
    });
    return { definitionId, instanceId, memberCount: objects.length, name };
  }

  function cloneMaterial(material) {
    if (Array.isArray(material)) return material.map(item => item.clone());
    if (!material || typeof material.clone !== 'function') throw new Error('Komponentenmaterial ist ungültig.');
    return material.clone();
  }

  function createInstance(objects, THREE, options = {}) {
    assertMeshObjects(objects);
    if (!THREE?.Mesh) throw new Error('Three.js ist für Komponenteninstanzen nicht verfügbar.');
    const definitionId = objects[0].userData.componentDefinitionId;
    const sourceInstanceId = objects[0].userData.componentInstanceId;
    if (!ID_PATTERN.test(definitionId || '') || !ID_PATTERN.test(sourceInstanceId || '') ||
        objects.some(object => object.userData.componentDefinitionId !== definitionId ||
          object.userData.componentInstanceId !== sourceInstanceId)) {
      throw new Error('Wähle eine vollständige Komponenteninstanz aus.');
    }
    const ordered = objects.slice().sort((a, b) => a.userData.componentMemberIndex - b.userData.componentMemberIndex);
    if (ordered.some((object, index) => object.userData.componentMemberIndex !== index)) {
      throw new Error('Die Komponenteninstanz ist unvollständig oder ungültig.');
    }
    const instanceId = options.instanceId || makeId('ins');
    const offset = options.offsetX == null ? 3 : Number(options.offsetX);
    if (!ID_PATTERN.test(instanceId) || !Number.isFinite(offset) || Math.abs(offset) > 10000) {
      throw new Error('Ungültige Komponenteninstanz oder Verschiebung.');
    }
    const groupId = ordered.length > 1 ? makeId('grp') : null;
    const copies = [];
    try {
      ordered.forEach((source, index) => {
        const copy = new THREE.Mesh(source.geometry, cloneMaterial(source.material));
        copy.position.copy(source.position);
        copy.position.x += offset;
        copy.rotation.copy(source.rotation);
        copy.scale.copy(source.scale);
        copy.userData = JSON.parse(JSON.stringify(source.userData));
        copy.userData.componentInstanceId = instanceId;
        copy.userData.componentMemberIndex = index;
        copy.userData.label = (source.userData.label || 'Objekt') + ' – Instanz';
        if (groupId) copy.userData.groupId = groupId;
        copies.push(copy);
      });
      return copies;
    } catch (error) {
      for (const copy of copies) {
        const materials = Array.isArray(copy.material) ? copy.material : [copy.material];
        materials.forEach(material => { try { material?.dispose?.(); } catch {} });
      }
      throw error;
    }
  }

  function makeUnique(objects, options = {}) {
    assertMeshObjects(objects);
    const definitionId = objects[0].userData.componentDefinitionId;
    const sourceInstanceId = objects[0].userData.componentInstanceId;
    if (!ID_PATTERN.test(definitionId || '') || !ID_PATTERN.test(sourceInstanceId || '') ||
        objects.some(object => object.userData.componentDefinitionId !== definitionId ||
          object.userData.componentInstanceId !== sourceInstanceId)) {
      throw new Error('Wähle eine vollständige Komponenteninstanz aus.');
    }
    const ordered = objects.slice().sort((a, b) => a.userData.componentMemberIndex - b.userData.componentMemberIndex);
    if (ordered.some((object, index) => object.userData.componentMemberIndex !== index ||
        (Number.isInteger(object.userData.componentMemberCount) && object.userData.componentMemberCount !== ordered.length) ||
        typeof object.geometry?.clone !== 'function')) {
      throw new Error('Die Komponenteninstanz ist unvollständig oder ihre Geometrie kann nicht kopiert werden.');
    }
    const uniqueDefinitionId = options.definitionId || makeId('cmp');
    const uniqueInstanceId = options.instanceId || makeId('ins');
    if (!ID_PATTERN.test(uniqueDefinitionId) || !ID_PATTERN.test(uniqueInstanceId) ||
        uniqueDefinitionId === definitionId || uniqueInstanceId === sourceInstanceId) {
      throw new Error('Ungültige Kennung für die eigenständige Komponente.');
    }
    const groupId = ordered.length > 1 ? makeId('grp') : null;
    const geometries = [];
    try {
      for (const object of ordered) {
        const geometry = object.geometry.clone();
        if (!geometry || geometry === object.geometry) throw new Error('Geometrie konnte nicht unabhängig kopiert werden.');
        geometries.push(geometry);
      }
    } catch (error) {
      geometries.forEach(geometry => { try { geometry?.dispose?.(); } catch {} });
      throw error;
    }
    ordered.forEach((object, index) => {
      object.geometry = geometries[index];
      object.userData.componentDefinitionId = uniqueDefinitionId;
      object.userData.componentInstanceId = uniqueInstanceId;
      object.userData.componentMemberIndex = index;
      object.userData.componentMemberCount = ordered.length;
      object.userData.componentName = String(options.name || object.userData.componentName || 'Komponente')
        .trim().slice(0, 80) || 'Komponente';
      if (groupId) object.userData.groupId = groupId;
    });
    return { definitionId: uniqueDefinitionId, instanceId: uniqueInstanceId, memberCount: ordered.length,
      name: ordered[0].userData.componentName };
  }

  function disposeUninserted(objects) {
    for (const object of objects || []) {
      const materials = Array.isArray(object?.material) ? object.material : [object?.material];
      materials.forEach(material => { try { material?.dispose?.(); } catch {} });
      // Component instances intentionally share definition geometry; never dispose it here.
    }
  }

  function validateMetadata(objects) {
    if (!Array.isArray(objects)) throw new Error('Komponentenobjekte sind ungültig.');
    const instances = new Map();
    const definitionMembers = new Map();
    for (const object of objects) {
      if (!object || typeof object !== 'object') continue;
      const present = COMPONENT_FIELDS.map(key => object[key] != null);
      if (!present.some(Boolean)) continue;
      if (!present.every(Boolean) || !ID_PATTERN.test(object.componentDefinitionId) ||
          !ID_PATTERN.test(object.componentInstanceId) || !Number.isInteger(object.componentMemberIndex) ||
          object.componentMemberIndex < 0 || object.componentMemberIndex >= 100 ||
          (object.componentMemberCount != null && (!Number.isInteger(object.componentMemberCount) ||
            object.componentMemberCount < 1 || object.componentMemberCount > 100)) ||
          (object.componentName != null && (typeof object.componentName !== 'string' || object.componentName.length > 80))) {
        throw new Error('Ungültige Komponenten-Metadaten.');
      }
      const key = object.componentDefinitionId + ':' + object.componentInstanceId;
      const members = instances.get(key) || new Set();
      if (members.has(object.componentMemberIndex)) throw new Error('Doppelte Komponententeile in einer Instanz.');
      if (object.componentMemberCount != null && [...members].some(index =>
          objects.some(candidate => candidate?.componentDefinitionId === object.componentDefinitionId &&
            candidate?.componentInstanceId === object.componentInstanceId &&
            candidate.componentMemberCount !== object.componentMemberCount))) {
        throw new Error('Komponenteninstanz besitzt widersprüchliche Teilezahlen.');
      }
      members.add(object.componentMemberIndex);
      instances.set(key, members);
      const definitionMembersSet = definitionMembers.get(object.componentDefinitionId) || new Set();
      definitionMembersSet.add(object.componentMemberIndex);
      definitionMembers.set(object.componentDefinitionId, definitionMembersSet);
    }
    const signatures = new Map();
    for (const [key, members] of instances) {
      const definitionId = key.slice(0, key.lastIndexOf(':'));
      const signature = [...members].sort((a, b) => a - b).join(',');
      const expected = [...definitionMembers.get(definitionId)].sort((a, b) => a - b).join(',');
      const instanceObjects = objects.filter(object => object?.componentDefinitionId + ':' +
        object?.componentInstanceId === key);
      const declaredCount = instanceObjects.find(object => Number.isInteger(object?.componentMemberCount))?.componentMemberCount;
      if ((declaredCount != null && declaredCount !== members.size) ||
          signature !== expected || members.size !== definitionMembers.get(definitionId).size) {
        throw new Error('Komponenteninstanz enthält nicht alle Teile ihrer Definition.');
      }
      if (signatures.has(definitionId) && signatures.get(definitionId) !== signature) {
        throw new Error('Komponenteninstanzen besitzen unterschiedliche Teilstrukturen.');
      }
      signatures.set(definitionId, signature);
    }
    return true;
  }

  function relinkSharedGeometry(objects) {
    const geometryByMember = new Map();
    const dispose = new Set();
    const membersByInstance = new Map();
    for (const object of objects || []) {
      const data = object?.userData;
      if (!data || !ID_PATTERN.test(data.componentDefinitionId || '') ||
          !ID_PATTERN.test(data.componentInstanceId || '') || !Number.isInteger(data.componentMemberIndex)) continue;
      const key = data.componentDefinitionId + ':' + data.componentInstanceId;
      const members = membersByInstance.get(key) || [];
      members.push(object);
      membersByInstance.set(key, members);
    }
    membersByInstance.forEach(members => {
      members.forEach(object => {
        if (object.userData.componentMemberCount == null) object.userData.componentMemberCount = members.length;
      });
    });
    for (const object of objects || []) {
      const data = object?.userData;
      if (!data || !ID_PATTERN.test(data.componentDefinitionId || '') ||
          !ID_PATTERN.test(data.componentInstanceId || '') || !Number.isInteger(data.componentMemberIndex)) continue;
      const key = data.componentDefinitionId + ':' + data.componentMemberIndex;
      if (!geometryByMember.has(key)) geometryByMember.set(key, object.geometry);
      else if (object.geometry !== geometryByMember.get(key)) {
        dispose.add(object.geometry);
        object.geometry = geometryByMember.get(key);
      }
    }
    dispose.forEach(geometry => {
      if (!(objects || []).some(object => object.geometry === geometry)) {
        try { geometry?.dispose?.(); } catch {}
      }
    });
  }

  function installUI() {
    const anchor = document.getElementById('duplicate');
    if (!anchor || document.getElementById('silmoCreateComponent')) return;
    const create = document.createElement('button');
    create.id = 'silmoCreateComponent';
    create.type = 'button';
    create.className = 'wide';
    create.textContent = '▦ Komponente erstellen';
    create.title = 'Aus der Auswahl eine wiederverwendbare Komponenten-Definition erstellen';
    const instance = document.createElement('button');
    instance.id = 'silmoCreateComponentInstance';
    instance.type = 'button';
    instance.className = 'wide';
    instance.textContent = '＋ Komponenteninstanz einsetzen';
    instance.title = 'Eine weitere Instanz der ausgewählten Komponente einsetzen';
    const unique = document.createElement('button');
    unique.id = 'silmoMakeComponentUnique';
    unique.type = 'button';
    unique.className = 'wide';
    unique.textContent = '◇ Komponente eigenständig machen';
    unique.title = 'Diese Instanz von der gemeinsamen Komponenten-Geometrie lösen';
    anchor.insertAdjacentElement('afterend', instance);
    instance.insertAdjacentElement('afterend', unique);
    anchor.insertAdjacentElement('afterend', create);
    create.addEventListener('click', () => {
      if (typeof window.__silmoComponentActions?.create === 'function') window.__silmoComponentActions.create();
      else document.getElementById('status').textContent = 'Komponentenwerkzeuge werden noch initialisiert.';
    });
    instance.addEventListener('click', () => {
      if (typeof window.__silmoComponentActions?.instantiate === 'function') window.__silmoComponentActions.instantiate();
      else document.getElementById('status').textContent = 'Komponentenwerkzeuge werden noch initialisiert.';
    });
    unique.addEventListener('click', () => {
      if (typeof window.__silmoComponentActions?.makeUnique === 'function') window.__silmoComponentActions.makeUnique();
      else document.getElementById('status').textContent = 'Komponentenwerkzeuge werden noch initialisiert.';
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installUI, { once: true });
    else installUI();
  }

  return Object.freeze({ createDefinition, createInstance, makeUnique, disposeUninserted, validateMetadata, relinkSharedGeometry, installUI });
});
